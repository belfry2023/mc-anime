// maid_wom_guard.js —— 防止「女仆拿 WoM(Weapons of Miracles) 武器」导致客户端闪退
//
// 崩溃链（crash-2026-12-10_19.54.46-client.txt）：
//   reascer.wom.gameasset.WOMAnimations.lambda$build$184 -> (Player) entity 强转
//   <- AnimationEvent.execute <- StaticAnimation.tick <- LivingEntityPatch.tick
// 也就是说 WoM 的武器动画事件里写死了「实体一定是玩家」，女仆一旦拿着 WoM 武器
// （契约之刃会把契约武器投影到女仆手上）播放 WoM 动画，客户端立刻 ClassCastException。
// WoM 2.0.171 仍未修（Modrinth 最新版就是 2.0.171）；契约之刃的配置里也没有武器黑名单。
//
// 这里做三道防线：
//   1) 每 20 tick 扫一遍女仆，手上/背包里有 wom: 物品就收回（丢到女仆脚下，不会消失）
//   2) /mkwomscan  只统计不收回，用来确认到底是哪只女仆拿了什么
//   3) /mkwomclean 手动全清一遍
var WOM_PREFIX = 'wom:'
var WOM_LAST_WARN = {}

function womIsMaid(e) {
    try { return String(e.type) === 'touhou_little_maid:maid' } catch (err) { return false }
}

function womIsWomItem(stack) {
    if (!stack) return false
    try {
        if (stack.empty) return false
        var id = String(stack.id)
        return id.indexOf(WOM_PREFIX) === 0
    } catch (err) { return false }
}

function womHeldStacks(m) {
    var out = []
    try { out.push(['main_hand', m.getMainHandItem()]) } catch (errA) {}
    try { out.push(['off_hand', m.getOffHandItem()]) } catch (errB) {}
    try { out.push(['head', m.getItemBySlot('head')]) } catch (errC) {}
    try { out.push(['chest', m.getItemBySlot('chest')]) } catch (errD) {}
    try { out.push(['legs', m.getItemBySlot('legs')]) } catch (errE) {}
    try { out.push(['feet', m.getItemBySlot('feet')]) } catch (errF) {}
    return out
}

// 女仆背包（车万女仆的 9 格 + 饰品）
function womMaidInvSlots(m) {
    var out = []
    try {
        var opt = m.getMaidInv()
        if (!opt) return out
        var inv = opt.orElse ? opt.orElse(null) : opt
        if (!inv) return out
        var n = 0
        try { n = inv.getSlots() } catch (errA) { try { n = inv.getContainerSize() } catch (errB) { n = 0 } }
        for (var i = 0; i < n; i++) {
            try { out.push(['inv' + i, inv.getStackInSlot(i)]) } catch (errC) {}
        }
    } catch (errD) {}
    return out
}

// 把物品丢在女仆脚下（不直接销毁，避免用户丢东西）
function womDropAt(m, stack) {
    try {
        var copy = stack.copy()
        var item = m.level.createEntity('minecraft:item')
        item.setItem(copy)
        item.setPos(m.x, m.y + 0.6, m.z)
        item.setDeltaMovement(0, 0, 0)
        item.setPickUpDelay(20)
        item.spawn()
        return true
    } catch (errDrop) {
        try { m.level.dropItem(m.x, m.y + 0.6, m.z, stack.copy()) ; return true } catch (errDrop2) {}
    }
    return false
}

function womClearOne(m, dryRun, out) {
    var stacks = womHeldStacks(m).concat(womMaidInvSlots(m))
    for (var i = 0; i < stacks.length; i++) {
        var slot = stacks[i][0]
        var stack = stacks[i][1]
        if (!womIsWomItem(stack)) continue
        var id = String(stack.id)
        var cnt = 0
        try { cnt = stack.count } catch (errCnt) { cnt = 1 }
        out.push({ maid: m, slot: slot, id: id, count: cnt })
        if (dryRun) continue
        // 先丢出来，再清空槽位
        womDropAt(m, stack)
        try {
            if (slot === 'main_hand') m.setItemSlot('main_hand', Item.of('minecraft:air'))
            else if (slot === 'off_hand') m.setItemSlot('off_hand', Item.of('minecraft:air'))
            else if (slot === 'head' || slot === 'chest' || slot === 'legs' || slot === 'feet') m.setItemSlot(slot, Item.of('minecraft:air'))
            else {
                var inv = m.getMaidInv().orElse(null)
                if (inv) {
                    var idx = parseInt(slot.substring(3), 10)
                    inv.setStackInSlot(idx, Item.of('minecraft:air'))
                }
            }
        } catch (errSet) {
            // 实在清不掉就先把物品复制走，至少不会再拿着
            console.error('[MKWOM] 清理槽位失败 slot=' + slot + ' err=' + errSet)
        }
    }
}

function womScanLevel(level, dryRun) {
    var found = []
    try {
        var list = level.getEntities()
        var arr = list.toArray ? list.toArray() : list
        for (var i = 0; i < arr.length; i++) {
            var e = arr[i]
            if (!womIsMaid(e)) continue
            womClearOne(e, dryRun, found)
        }
    } catch (errScan) {
        console.error('[MKWOM] scan error: ' + errScan)
    }
    return found
}

function womMaidName(m) {
    var s = ''
    try { s = String(m.customName ? m.customName.string : '') } catch (errA) {}
    if (!s) s = '女仆'
    return s
}

// 装备变化时立刻拦截（startup_scripts/snipe_events.js 转发过来）
// 这条是「立刻」防线：物品刚进女仆手里就被收走，避免哪怕 1 tick 的 WoM 动画
global.mkWomEquip = function (event) {
    try {
        var e = event.getEntity()
        if (!womIsMaid(e)) return
        var to = event.getTo()
        if (!womIsWomItem(to)) return
        var slotName = ''
        try { slotName = String(event.getSlot()) } catch (errSlot) {}
        var key = ''
        if (slotName.indexOf('MAINHAND') === 0) key = 'main_hand'
        else if (slotName.indexOf('OFFHAND') === 0) key = 'off_hand'
        else if (slotName.indexOf('HEAD') === 0) key = 'head'
        else if (slotName.indexOf('CHEST') === 0) key = 'chest'
        else if (slotName.indexOf('LEGS') === 0) key = 'legs'
        else if (slotName.indexOf('FEET') === 0) key = 'feet'
        if (!key) return
        var id = ''
        var cnt = 0
        try { id = String(to.id) } catch (errId) {}
        try { cnt = to.count } catch (errCnt) { cnt = 1 }
        womDropAt(e, to)
        try { e.setItemSlot(key, Item.of('minecraft:air')) } catch (errClear) {}
        var msg = '§c[MK] 女仆不能拿 WoM 武器（' + id + '），已自动收下放到地上'
        try {
            var p = e.level.getNearestPlayer(e, 24)
            if (p) p.tell(Text.of(msg))
        } catch (errTell) {}
        console.log('[MKWOM] removed on equip: ' + id + ' x' + cnt + ' slot=' + key)
    } catch (errEquip) {
        console.error('[MKWOM] equip guard error: ' + errEquip)
    }
}

ServerEvents.tick(function (event) {
    try {
        var server = event.server
        if (!server) return
        if (server.tickCount % 20 !== 0) return
        var levels = server.getAllLevels ? server.getAllLevels() : [server.overworld()]
        var arr = levels.toArray ? levels.toArray() : levels
        for (var i = 0; i < arr.length; i++) {
            var found = womScanLevel(arr[i], false)
            if (!found.length) continue
            var w = found[0]
            var msg = '§e[MK] 已从 ' + womMaidName(w.maid) + ' 身上收回 WoM 武器 ' + w.id + ' ×' + w.count + '（拿 WoM 武器会闪退）'
            try {
                var p = w.maid.level.getNearestPlayer(w.maid, 24)
                if (p) p.tell(Text.of(msg))
            } catch (errTell) {}
            console.log('[MKWOM] ' + msg.replace(/§./g, ''))
            break
        }
    } catch (errTick) {
        if (WOM_LAST_WARN.tick !== Math.floor(Date.now() / 30000)) {
            WOM_LAST_WARN.tick = Math.floor(Date.now() / 30000)
            console.error('[MKWOM] tick guard error: ' + errTick)
        }
    }
})

ServerEvents.commandRegistry(function (event) {
    var L = event.commands.literal
    var playerSource = function (ctx) { return ctx.source.playerOrException }

    event.register(L('mkwomscan').executes(function (ctx) {
        var p = playerSource(ctx)
        var found = womScanLevel(p.level, true)
        if (!found.length) {
            p.tell(Text.of('§a[MK] 没有发现带 WoM 武器的女仆。'))
        } else {
            p.tell(Text.of('§e[MK] 发现 ' + found.length + ' 件 WoM 武器挂在女仆身上：'))
            for (var i = 0; i < found.length; i++) {
                var f = found[i]
                p.tell(Text.of('§7 - ' + womMaidName(f.maid) + ' [' + f.slot + '] ' + f.id + ' ×' + f.count))
            }
            p.tell(Text.of('§7输入 /mkwomclean 把这些武器全部收回（会丢在女仆脚下）'))
        }
    }))

    event.register(L('mkwomclean').executes(function (ctx) {
        var p = playerSource(ctx)
        var found = womScanLevel(p.level, false)
        if (!found.length) {
            p.tell(Text.of('§a[MK] 没有需要清理的 WoM 武器。'))
        } else {
            p.tell(Text.of('§e[MK] 已收回 ' + found.length + ' 件 WoM 武器（物品丢在女仆脚下，别忘了捡）：'))
            for (var i = 0; i < found.length; i++) {
                var f = found[i]
                p.tell(Text.of('§7 - ' + womMaidName(f.maid) + ' [' + f.slot + '] ' + f.id + ' ×' + f.count))
            }
        }
    }))
})
