# -*- coding: utf-8 -*-
"""重写 NPC 冒烟测试：验证「清场重摆」后永远只有一套。"""
import io

p = 'tools/_smoke_npc.js'
s = io.open(p, encoding='utf-8').read()

# 1) 让 stub 的 kill 命令真的删实体
hook = '''
// kill 命令要真的删掉实体（否则测不出「清场重摆」）
const _rcs = server.runCommandSilent;
server.runCommandSilent = (c) => {
  _rcs(c);
  if (c.indexOf('kill @e') >= 0 && c.indexOf('mk_story_npc') >= 0) {
    for (const e of entities) {
      try { if (!e._dead && e.tags && e.tags.contains('mk_story_npc')) e._dead = true; } catch (x) { }
    }
  }
};
'''
i = s.index('let fails = 0;')
s = s[:i] + hook + '\n' + s[i:]

# 2) 换掉场景
j = s.index('let fails = 0;')
head = s[:j]

body = u'''let fails = 0;
function check(name, ok, extra) {
  console.log((ok ? '  OK   ' : '  FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) fails++;
}
function npcList() {
  spawnVillagersFromCmds();
  return entities.filter((e) => !e._dead && e.tags && e.tags.contains('mk_story_npc'));
}
function tagged(k) { return npcList().filter((e) => e.tags.contains('mk_npc_' + k)); }

A.x = 10; A.y = 64; A.z = 10;
// 1) 摆一次 = 4 个
api.mkSpawnNpcs(A);
check('摆一次 4 个', npcList().length === 4, 'now=' + npcList().length);
check('四个名字各 1', ['mila', 'jenny', 'rin', 'taotao'].every((k) => tagged(k).length === 1),
  ['mila', 'jenny', 'rin', 'taotao'].map((k) => k + '=' + tagged(k).length).join(' '));

// 2) 再摆一次：仍然只有 4 个（旧的被 kill 掉）
api.mkSpawnNpcs(A);
check('再摆一次仍是 4 个', npcList().length === 4, 'now=' + npcList().length);
check('凛没有变两个', tagged('rin').length === 1, 'rin=' + tagged('rin').length);

// 3) 手动塞 3 个重复的凛（模拟旧 bug 残留），再摆 → 只剩 1 个
for (let k = 0; k < 3; k++) {
  const dup = level.createEntity('touhou_little_maid:maid');
  dup.tags.add('mk_story_npc');
  dup.tags.add('mk_npc_rin');
  dup.setPos(A.x + 20 + k, A.y, A.z);
}
check('塞完后确实多了', tagged('rin').length === 4, 'rin=' + tagged('rin').length);
api.mkSpawnNpcs(A);
check('清场后凛只剩 1 个', tagged('rin').length === 1, 'rin=' + tagged('rin').length);
check('总数回到 4', npcList().length === 4, 'now=' + npcList().length);

// 4) mkEnsureNpcs 在人就在附近时什么都不做
const n0 = npcList().length;
api.mkEnsureNpcs(A);
check('有人在附近就不重复摆', npcList().length === n0, 'now=' + npcList().length);

// 5) 跑到很远：30 秒冷却后才会把人叫过来，且只有一套
A.x = 500; A.y = 64; A.z = 500;
api.mkEnsureNpcs(A);          // 第一次：cooldown 写入
const n1 = npcList().length;
check('第一次叫人不翻倍', n1 === 4, 'now=' + n1);
api.mkEnsureNpcs(A);          // 冷却内：不动
check('冷却内不再摆', npcList().length === n1, 'now=' + npcList().length);

console.log('\\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
'''
io.open(p, 'w', encoding='utf-8', newline='\n').write(head + body)
print('rewritten')
