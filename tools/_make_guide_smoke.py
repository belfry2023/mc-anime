# -*- coding: utf-8 -*-
"""用 _smoke_coop.js 的桩环境，生成 _smoke_guide.js：验证「葬礼找不到」修复后的指路逻辑。"""
import io

src = io.open('tools/_smoke_coop.js', encoding='utf-8').read()
lines = src.split('\n')

# 保留到 exportNames 那一段（含），并扩展导出名
cut = None
for i, l in enumerate(lines):
    if l.strip().startswith("'mkQueueTick', 'mkInteract'"):
        cut = i
        break
assert cut is not None
head = lines[:cut + 1]
head[cut] = ("  'mkQueueTick', 'mkInteract', 'mkCoopJoin', 'mkMembers', "
             "'mkTargetHint', 'mkDir', 'mkRangeTo', 'mkNearestUnlitLamp', 'mkNearestEndingPos', 'mkPointAt'];")
head = '\n'.join(head)

runner = u'''
const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'PlayerEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
);
const api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
  global.EntityEvents, global.PlayerEvents, global.Item, global.NBT, global.Text, console);
console.log('LOAD OK');

// 让 level 支持写方块（stub 原本没有 setBlock）
if (!level.setBlock) {
  const blocks = new Map();
  const origGet = level.getBlock ? level.getBlock.bind(level) : null;
  level.setBlock = (x, y, z, id) => blocks.set(x + ',' + y + ',' + z, id);
  level.getBlock = (x, y, z) => {
    const k = x + ',' + y + ',' + z;
    if (blocks.has(k)) return { id: blocks.get(k) };
    return origGet ? origGet(x, y, z) : { id: 'minecraft:air' };
  };
}

let fails = 0;
function check(name, ok, extra) {
  console.log((ok ? '  OK   ' : '  FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) fails++;
}

// ---- A) 第一幕 talk 步：指路应带 NPC 名 + 距离 + 方位
api.mkSpawnNpcs(A);
A.x = 3; A.y = 64; A.z = 7;
const talkStep = api.mkCurStep(A);
check('talk 步类型', talkStep && talkStep.type === 'talk');
const hintTalk = api.mkTargetHint(A, talkStep);
console.log('     talk hint = ' + hintTalk);
check('talk 提示含距离', /在 \\d+ 格/.test(hintTalk), hintTalk);
check('talk 提示含方位', /(北|南|东|西|脚下)/.test(hintTalk));

// ---- B) 灯步：摆 4 盏灯后，指路应指向最近未点的那盏
api.mkPlaceLamps(A);
A.x = 1; A.y = 64; A.z = 1;
const lamp = api.mkNearestUnlitLamp(A);
check('找到未点的灯', !!lamp, JSON.stringify(lamp));
const lightStep = { type: 'light', n: 4 };
const hintLight = api.mkTargetHint(A, lightStep);
console.log('     light hint = ' + hintLight);
check('灯提示含"还差"', /还差/.test(hintLight), hintLight);
check('灯提示含方位', /(北|南|东|西|脚下)/.test(hintLight));

// 点亮最近的灯后，应指向另一盏
if (lamp) {
  level.setBlock(lamp.x, lamp.y, lamp.z, 'minecraft:sea_lantern');
  const lamp2 = api.mkNearestUnlitLamp(A);
  check('点亮后换下一盏', !!lamp2 && (lamp2.x !== lamp.x || lamp2.z !== lamp.z), JSON.stringify(lamp2));
}

// ---- C) 结局步：立碑后指路应给出最近碑
api.mkPlaceEndings(A);
A.x = 0; A.y = 64; A.z = 0;
const hintEnd = api.mkTargetHint(A, { type: 'ending' });
console.log('     ending hint = ' + endHintSafe(hintEnd));
function endHintSafe(x) { return x; }
check('结局提示含"碑"', /碑/.test(hintEnd), hintEnd);

// ---- D) 葬礼自动开演：mkLedger 后 100 tick 应自动显示 ch2_funeral
A.persistentData.putInt('mkStage', 1);
A.persistentData.putInt('mkStep', 1);
A.persistentData.putString('mkNode', 'ch2_book');
A.persistentData.putLong('mkPickUntil', 0);
api.mkTryLedger(A, 'none');
const stepAfter = api.mkStep(A);
check('合上簿子后 step=2', stepAfter === 2, 'step=' + stepAfter);
const nodeBefore = api.mkD(A).getString('mkNode');
for (let i = 0; i < 120; i++) { server.tickCount += 5; api.mkQueueTick(server); }
const nodeAfter = api.mkD(A).getString('mkNode');
console.log('     node: ' + nodeBefore + ' -> ' + nodeAfter);
check('100 tick 后自动到 ch2_funeral', nodeAfter === 'ch2_funeral', nodeAfter);

// ---- E) NPC 丢失自动补摆
const before = api.mkFlag(A, 'npcRespawn');
api.mkPointAt(A);
const after = api.mkFlag(A, 'npcRespawn');
check('mkPointAt 无异常', true);

console.log('\\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
'''

tail = runner
io.open('tools/_smoke_guide.js', 'w', encoding='utf-8', newline='\n').write(head + tail)
print('written')
