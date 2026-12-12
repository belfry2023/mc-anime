# -*- coding: utf-8 -*-
"""修 maid_wom_guard.js：不再把 'main_hand' 字符串传给 setItemSlot（Rhino 会强转 EquipmentSlot 枚举 → 崩存档）"""
import io, sys

PATH = r'game\.minecraft\kubejs\server_scripts\maid_wom_guard.js'

with io.open(PATH, 'r', encoding='utf-8', newline='') as f:
    src = f.read()
before = src
crlf = '\r\n' in src
text = src.replace('\r\n', '\n')

# 1) 追加两个辅助函数（放在 womDropAt 之后）
helper = '''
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
'''
anchor = "// ── 防线 1：装备变化时立刻拦截"
assert anchor in text, 'anchor 1 missing'
text = text.replace(anchor, helper.strip('\n') + '\n\n' + anchor, 1)

# 2) 装备事件体：改用 event.getSlot() 拿到的枚举对象
old_equip = '''        var slotName = ''
        try { slotName = String(event.getSlot()) } catch (errSlot) {}
        var key = ''
        if (slotName.indexOf('MAINHAND') === 0) key = 'main_hand'
        else if (slotName.indexOf('OFFHAND') === 0) key = 'off_hand'
        else if (slotName.indexOf('HEAD') === 0) key = 'head'
        else if (slotName.indexOf('CHEST') === 0) key = 'chest'
        else if (slotName.indexOf('LEGS') === 0) key = 'legs'
        else if (slotName.indexOf('FEET') === 0) key = 'feet'
        if (!key) return'''
new_equip = '''        var slotObj = null
        try { slotObj = event.getSlot() } catch (errSlot) {}
        if (!slotObj) return
        var key = ''
        try { key = String(slotObj) } catch (errName) {}'''
assert old_equip in text, 'old_equip missing'
text = text.replace(old_equip, new_equip, 1)

old_clear = '''        womDropAt(e, to)
        try { e.setItemSlot(key, Item.of('minecraft:air')) } catch (errClear) {}'''
new_clear = '''        womDropAt(e, to)
        womClearSlot(e, slotObj)'''
assert old_clear in text, 'old_clear missing'
text = text.replace(old_clear, new_clear, 1)

# 3) 手动扫描/清理：同样用枚举对象
old_scan = '''            var slots = []
            try { slots.push(['main_hand', e.getMainHandItem()]) } catch (errA) {}
            try { slots.push(['off_hand', e.getOffHandItem()]) } catch (errB) {}
            for (var s = 0; s < slots.length; s++) {
                var stack = slots[s][1]
                if (!womIsWomItem(stack)) continue
                var rec = { maid: e, slot: slots[s][0], id: String(stack.id), count: stack.count }
                found.push(rec)
                if (dryRun) continue
                womDropAt(e, stack)
                try {
                    if (rec.slot === 'main_hand') e.setItemSlot('main_hand', Item.of('minecraft:air'))
                    else e.setItemSlot('off_hand', Item.of('minecraft:air'))
                } catch (errClear) {}
            }'''
new_scan = '''            var slots = []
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
            }'''
assert old_scan in text, 'old_scan missing'
text = text.replace(old_scan, new_scan, 1)

if crlf:
    text = text.replace('\n', '\r\n')
with io.open(PATH, 'w', encoding='utf-8', newline='') as f:
    f.write(text)
print('patched maid_wom_guard.js: %d -> %d bytes' % (len(before), len(text)))
