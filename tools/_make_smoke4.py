# -*- coding: utf-8 -*-
"""由 _smoke_story3.js 生成 _smoke_story4.js：全程只用「键盘」（数字键选项 + J 交互），不模拟鼠标。"""
import io

src = io.open('tools/_smoke_story3.js', encoding='utf-8').read()
s = src

import re

# 0) 让物品栏里也有名字簿（第 2 格），模拟真实存档
s = s.replace(
    "inventory: { getSlots: () => 36, getStackInSlot: (i) => (i === 0 ? { id: 'minecraft:nether_star', count: 1 } : null) },",
    "inventory: { getSlots: () => 36, getStackInSlot: (i) => (i === 0 ? { id: 'minecraft:nether_star', count: 1 } : (i === 1 ? { id: 'minecraft:written_book', count: 1 } : null)) },")

# 0b) 测试里直接调 mkPick 时强制生效（绕开“开窗期”，真实玩家是按键触发）
s = re.sub(r'api\.mkPick\((p), (\d+)\)', r'api.mkPick(\1, \2, true)', s)

# 1) 导出 mkInteract 等
s = s.replace(
    "'mkNum', 'mkFlag', 'mkSpawnNpcs', 'mkTrySpawnWitch', 'mkFinishChapter', 'mkHud', 'mkQueueTick'];",
    "'mkNum', 'mkFlag', 'mkSpawnNpcs', 'mkTrySpawnWitch', 'mkFinishChapter', 'mkHud', 'mkQueueTick',\n  'mkInteract', 'mkPickOpen', 'mkInteractLight', 'mkInteractEnding', 'mkEraseNearestName'];")

# 2) 标题
s = s.replace('// 全流程冒烟测试（无指令玩法）', '// 全流程冒烟测试 v2：只用键盘（数字键选选项 + J 交互），不模拟鼠标右键')

# 3) 点灯：右键 → 按 J
old_lamp = """console.log('\\n== 3) 右键点灯 ==');
const rc = captured.rightClick[0];
lampCmds.forEach((c, idx) => {
  const m = c.match(/setblock (-?\\d+) (-?\\d+) (-?\\d+)/);
  p.server.tickCount += 25;
  rc({ player: p, block: { x: parseInt(m[1]), y: parseInt(m[2]), z: parseInt(m[3]) }, cancel() { } });
  console.log('  第 ' + (idx + 1) + ' 盏 → lamps=' + api.mkNum(p, 'lamps') + ' step=' + api.mkStep(p));
});"""
new_lamp = """console.log('\\n== 3) 按 J 点灯（无鼠标）==');
const rc = captured.rightClick[0];
for (let idx = 0; idx < 4; idx++) {
  p.server.tickCount += 25;
  api.mkInteract(p);
  console.log('  第 ' + (idx + 1) + ' 次按 J → lamps=' + api.mkNum(p, 'lamps') + ' step=' + api.mkStep(p));
}"""
assert old_lamp in s, 'lamp block not found'
s = s.replace(old_lamp, new_lamp, 1)

# 4) 名字簿：右键 → J / Shift+J
old_ledger = """p._sneak = false; api.mkTryLedger(p); flush('ledger-right');"""
new_ledger = """p._sneak = false; api.mkInteract(p); flush('J-ledger-closed');"""
assert old_ledger in s, 'ledger block not found'
s = s.replace(old_ledger, new_ledger, 1)

# 5) 结局碑：右键 → J
old_end = """const last = endCmds[endCmds.length - 1];
if (last) {
  const m = last.match(/setblock (-?\\d+) (-?\\d+) (-?\\d+)/);
  rc({ player: p, block: { x: parseInt(m[1]), y: parseInt(m[2]), z: parseInt(m[3]) }, cancel() { } });
  flush('ending-click');
  console.log('  stage =', api.mkStage(p), ' 刻痕 =', api.mkNum(p, 'loops'));
}"""
new_end = """api.mkInteract(p);
flush('J-ending');
console.log('  stage =', api.mkStage(p), ' 刻痕 =', api.mkNum(p, 'loops'));"""
assert old_end in s, 'ending block not found'
s = s.replace(old_end, new_end, 1)

io.open('tools/_smoke_story4.js', 'w', encoding='utf-8', newline='\n').write(s)
print('wrote tools/_smoke_story4.js')
