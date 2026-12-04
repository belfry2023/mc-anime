# -*- coding: utf-8 -*-
"""重写 _smoke_npc.js 场景：tag 查重 / 补摆 / 挪近 / 不误删认不出的。"""
import io

src = io.open('tools/_smoke_npc.js', encoding='utf-8').read()
i = src.index('let fails = 0;')
head = src[:i]

body = u'''let fails = 0;
function check(name, ok, extra) {
  console.log((ok ? '  OK   ' : '  FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) fails++;
}
function npcList() {
  spawnVillagersFromCmds();
  return entities.filter((e) => !e._dead && e.tags && e.tags.contains('mk_story_npc'));
}
function tagged(key) { return npcList().filter((e) => e.tags.contains('mk_npc_' + key)); }

A.x = 10; A.y = 64; A.z = 10;
api.mkEnsureNpcs(A);
check('首次生成 4 个', npcList().length === 4, 'now=' + npcList().length);
check('米拉/珍妮/凛/老陶 各 1 个',
  tagged('mila').length === 1 && tagged('jenny').length === 1 && tagged('rin').length === 1 && tagged('taotao').length === 1,
  ['mila', 'jenny', 'rin', 'taotao'].map((k) => k + '=' + tagged(k).length).join(' '));

const before = npcList().length;
api.mkEnsureNpcs(A);
check('重复调用不增员', npcList().length === before, 'now=' + npcList().length);

// 模拟旧版本留下的重复：只有 mk_story_npc、带同样专属 tag
for (let k = 0; k < 2; k++) {
  const dup = level.createEntity('touhou_little_maid:maid');
  dup.tags.add('mk_story_npc');
  dup.tags.add('mk_npc_mila');
  dup.setPos(A.x + 30 + k, A.y, A.z);
}
api.mkEnsureNpcs(A);
check('清掉重复后仍 4 个', npcList().length === 4, 'now=' + npcList().length);
check('米拉只剩 1 个', tagged('mila').length === 1, 'mila=' + tagged('mila').length);

// 认不出来的（没有专属 tag、名字也认不出）绝不能被删
const stranger = level.createEntity('minecraft:zombie');
stranger.tags.add('mk_story_npc');
stranger.setPos(A.x + 5, A.y, A.z);
api.mkEnsureNpcs(A);
check('认不出的不动它', npcList().filter((e) => e === stranger && !e._dead).length === 1);

// 玩家跑远：NPC 被挪过来而不是再生成一批
A.x = 300; A.y = 64; A.z = 300;
api.mkEnsureNpcs(A);
const near = npcList().filter((e) => Math.abs(e.x - A.x) < 8 && Math.abs(e.z - A.z) < 8);
check('跑远后被我方 NPC 跟上', near.length >= 4, 'near=' + near.length);
check('总数没有翻倍', npcList().length <= 5, 'now=' + npcList().length);

console.log('\\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
'''
io.open('tools/_smoke_npc.js', 'w', encoding='utf-8', newline='\n').write(head + body)
print('rewritten')
