// maid_wom_guard.js —— 禁止女仆持有 WoM(Weapons of Miracles) 武器
//
// 崩溃链（crash-2026-12-10_19.54.46-client.txt）：
//   reascer.wom.gameasset.WOMAnimations.lambda$build$184 -> (Player) entity 强转
//   <- AnimationEvent.execute <- StaticAnimation.tick <- LivingEntityPatch.tick
// 也就是 WoM 的武器动画事件里写死「实体一定是玩家」；女仆拿着 WoM 武器播那套动画
// 就会客户端 ClassCastException 闪退（牛奶 / 契约物品会触发她进动画）。
//
// 做法（纯事件驱动，**没有任何周期扫描**）：
//   1) LivingEquipmentChangeEvent：女仆任何槽位一换上 wom: 物品，立刻拦下并丢回地面
//   2) PlayerInteractEvent.EntityInteract：玩家拿 wom: 物品右键女仆，直接取消交互
// 只有当「有人真的往女仆身上塞 WoM 武器」时才会跑几行代码，平时零开销。
//
// /mkwomclean 仅在你主动执行时扫描一次（手动诊断用，不会自动跑）。
var WOM_PREFIX = 'wom:'

function womIsMaid(e) {
    try { return String(e.type) === 'touhou_little_maid:maid' } catch (err) { return false }
}

function womIsWomItem(stack) {
    if (!stack) return false
    try {
        if (stack.empty) return false
        return String(stack.id).indexOf(WOM_PREFIX) === 0
    } catch (err) { return false }
}

function womMaidName(m) {
    var s = ''
    try { s = String(m.customName ? m.customName.string : '') } catch (errA) {}
    return s || '女仆'
}

function womDropAt(m, stack) {
    try {
        var item = m.level.createEntity('minecraft:item')
        item.setItem(stack.copy())
        item.setPos(m.x, m.y + 0.6, m.z)
        item.setDeltaMovement(0, 0, 0)
        item.setPickUpDelay(20)
        item.spawn()
        return true
    } catch (errDrop) {
        try { m.level.dropItem(m.x, m.y + 0.6, m.z, stack.copy()); return true } catch (errDrop2) {}
    }
    return false
}

// ── 槽位工具：只用 EquipmentSlot 对象，绝不把字符串传给 setItemSlot（Rhino 强转会抛
//    IllegalArgumentException: 'main_hand' is not a valid enum constant，直接把存档 tick 崩掉）──
function womESlot(name) {
    try { return Java.loadClass('net.minecraft.world.entity.EquipmentSlot')[name] } catch (errES) {}
    return null
}

function womClearSlot(m, slotObj) {
    if (!m || !slotObj) return false
    try { m.setItemSlot(slotObj, Item.of('minecraft:air')); return true } catch (errC1) {}
    try { m.setItemSlot(slotObj, Item.of('minecraft:air', 0)); return true } catch (errC2) {}
    try {
        console.error('[MKWOM] clear slot failed: ' + slotObj)
    } catch (errC3) {}
    return false
}

// ── 防线 1：装备变化时立刻拦截（startup_scripts/snipe_events.js 转发） ──
global.mkWomEquip = function (event) {
    try {
        var e = event.getEntity()
        if (!womIsMaid(e)) return
        var to = event.getTo()
        if (!womIsWomItem(to)) return
        var slotObj = null
        try { slotObj = event.getSlot() } catch (errSlot) {}
        if (!slotObj) return
        var key = ''
        try { key = String(slotObj) } catch (errName) {}
        var id = ''
        var cnt = 0
        try { id = String(to.id) } catch (errId) {}
        try { cnt = to.count } catch (errCnt) { cnt = 1 }
        womDropAt(e, to)
        womClearSlot(e, slotObj)
        try {
            var p = e.level.getNearestPlayer(e, 24)
            if (p) p.tell(Text.of('§c[MK] 女仆不能拿 WoM 武器（' + id + '），已还到地上'))
        } catch (errTell) {}
        console.log('[MKWOM] blocked equip: ' + id + ' x' + cnt + ' slot=' + key)
    } catch (errEquip) {
        console.error('[MKWOM] equip guard error: ' + errEquip)
    }
}

// ── 防线 2：玩家拿 WoM 物品右键女仆 → 取消交互（不给塞进手上/背包） ──
global.mkWomInteract = function (event) {
    try {
        var target = event.getTarget()
        if (!target || !womIsMaid(target)) return
        if (!womIsWomItem(event.getItemStack())) return
        event.setCanceled(true)
        var p = event.getEntity()
        try { p.tell(Text.of('§c[MK] 女仆不能用 WoM 武器（会闪退），想吃灰请自己拿')) } catch (errTell) {}
    } catch (errInteract) {
        console.error('[MKWOM] interact guard error: ' + errInteract)
    }
}

// ── 手动诊断：只在执行命令时扫一次 ──
function womScanOnce(level, dryRun) {
    var found = []
    try {
        var list = level.getEntities()
        var arr = list.toArray ? list.toArray() : list
        for (var i = 0; i < arr.length; i++) {
            var e = arr[i]
            if (!womIsMaid(e)) continue
            var slots = []
            try { slots.push([womESlot('MAINHAND'), 'main_hand', e.getMainHandItem()]) } catch (errA) {}
            try { slots.push([womESlot('OFFHAND'), 'off_hand', e.getOffHandItem()]) } catch (errB) {}
            for (var s = 0; s < slots.length; s++) {
                var slotObj = slots[s][0]
                var stack = slots[s][2]
                if (!womIsWomItem(stack)) continue
                var rec = { maid: e, slot: slots[s][1], id: String(stack.id), count: stack.count }
                found.push(rec)
                if (dryRun) continue
                womDropAt(e, stack)
                womClearSlot(e, slotObj)
            }
        }
    } catch (errScan) {
        console.error('[MKWOM] scan error: ' + errScan)
    }
    return found
}

ServerEvents.commandRegistry(function (event) {
    var L = event.commands.literal

    event.register(L('mkwomscan').executes(function (ctx) {
        var p = ctx.source.playerOrException
        var found = womScanOnce(p.level, true)
        if (!found.length) {
            p.tell(Text.of('§a[MK] 当前没有女仆拿着 WoM 武器。'))
            return 1
        }
        p.tell(Text.of('§e[MK] 发现 ' + found.length + ' 件：'))
        for (var i = 0; i < found.length; i++) {
            var f = found[i]
            p.tell(Text.of('§7 - ' + womMaidName(f.maid) + ' [' + f.slot + '] ' + f.id + ' ×' + f.count))
        }
        return 1
    }))

    event.register(L('mkwomclean').executes(function (ctx) {
        var p = ctx.source.playerOrException
        var found = womScanOnce(p.level, false)
        p.tell(Text.of(found.length ? ('§e[MK] 已收回 ' + found.length + ' 件 WoM 武器（丢在女仆脚边）') : '§a[MK] 没有需要清理的。'))
        return 1
    }))
})
