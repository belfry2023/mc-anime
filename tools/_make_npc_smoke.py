# -*- coding: utf-8 -*-
"""生成 _smoke_npc.js：验证剧情 NPC 不会重复生成（查重 / 补摆 / 挪近 / 删多余）。"""
import io

src = io.open('tools/_smoke_coop.js', encoding='utf-8').read().split('\n')
head = '\n'.join(src[:114])   # 到 C.server/B/A 绑定为止

body = u'''

// ---- stub 补充：实体列表 / discard ----
const _ce = level.createEntity.bind(level);
level.createEntity = (id) => {
  const e = _ce(id);
  if (!e.discard) { e.discard = () => { e._dead = true; }; }
  return e;
};
level.getAllEntities = () => entities.filter((e) => !e._dead);

function spawnVillagersFromCmds() {
  // 把 summon minecraft:villager 的命令合成实体（否则查重永远找不到老陶）
  for (const c of cmds) {
    if (c.indexOf('summon minecraft:villager') >= 0 && c.indexOf('mk_story_npc') >= 0) {
      const key = 'villager@' + c;
      if (spawnVillagersFromCmds.done[key]) continue;
      spawnVillagersFromCmds.done[key] = true;
      const e = {
        type: 'minecraft:villager',
        tags: { _s: new Set(['mk_story_npc']), contains(t) { return this._s.has(t); }, add(t) { this._s.add(t); } },
        x: 0, y: 64, z: 0, uuid: 'v-' + Math.random(),
        setPos(x, y, z) { this.x = x; this.y = y; this.z = z; },
        teleportTo(x, y, z) { this.x = x; this.y = y; this.z = z; this._tp = true; },
        getName: () => Comp.literal(u'\u8001\u9676'),
        getCustomName: () => Comp.literal(u'\u8001\u9676'),
        discard() { this._dead = true; }
      };
      entities.push(e);
    }
  }
}
spawnVillagersFromCmds.done = {};

const file = path.join('game', '.minecraft', 'kubejs', 'server_scripts', 'story.js');
const code = fs.readFileSync(file, 'utf8');
const exportNames = ['mkEnsureNpcs', 'mkSpawnNpcs', 'mkAllNpcs', 'mkPointAt', 'mkCurStep', 'mkD',
  'mkStage', 'mkStep', 'mkFlag', 'mkPlaceLamps'];
const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'PlayerEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
);
const api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
  global.EntityEvents, global.PlayerEvents, global.Item, global.NBT, global.Text, console);
console.log('LOAD OK');

let fails = 0;
function check(name, ok, extra) {
  console.log((ok ? '  OK   ' : '  FAIL ') + name + (extra ? '  ' + extra : ''));
  if (!ok) fails++;
}
function npcList() {
  spawnVillagersFromCmds();
  return entities.filter((e) => !e._dead && e.tags && e.tags.contains('mk_story_npc'));
}
function nameOf(e) {
  try { return String(e.getName().getString()).replace(/\\u00a7./g, ''); } catch (err) { return '?'; }
}
function counts() {
  const m = {};
  for (const e of npcList()) { const n = nameOf(e); m[n] = (m[n] || 0) + 1; }
  return m;
}

A.x = 10; A.y = 64; A.z = 10;
// 1) 第一次摆：4 个（米拉/珍妮/凛/老陶）
api.mkEnsureNpcs(A);
let c = counts();
check('首次生成 4 个', npcList().length === 4, JSON.stringify(c));
check('每个名字只 1 个', Object.keys(c).every((k) => c[k] === 1), JSON.stringify(c));

// 2) 再调一次：不应该多
const before = npcList().length;
api.mkEnsureNpcs(A);
check('重复调用不增员', npcList().length === before, 'now=' + npcList().length);

// 3) 手动塞两个同名重复（模拟之前 bug 留下的）
const d1 = level.createEntity('touhou_little_maid:maid');
d1.tags.add('mk_story_npc');
d1.setCustomName(Comp.literal(u'\\u00a7d\\\\u7c73\\\\u62c9'));
const d2 = level.createEntity('touhou_little_maid:maid');
d2.tags.add('mk_story_npc');
d2.setCustomName(Comp.literal(u'\\u00a7d\\\\u7c73\\\\u62c9'));
api.mkEnsureNpcs(A);
c = counts();
check('清掉重复后仍 4 个', npcList().length === 4, JSON.stringify(c));
check('米拉只剩 1 个', c['\\u7c73\\u62c9'] === 1 || c['\\\\u7c73\\\\u62c9'] === 1, JSON.stringify(c));

// 4) 玩家跑远：NPC 应该被挪过来（而不是再生成一批）
A.x = 300; A.y = 64; A.z = 300;
api.mkEnsureNpcs(A);
const near = npcList().filter((e) => (Math.abs(e.x - A.x) < 8 && Math.abs(e.z - A.z) < 8));
check('跑远后 NPC 被挪到身边', near.length === 4, 'near=' + near.length);
check('挪动后总数仍是 4', npcList().length === 4, 'now=' + npcList().length);

console.log('\\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
'''

io.open('tools/_smoke_npc.js', 'w', encoding='utf-8', newline='\n').write(head + body.replace("u'", "'"))
print('written')
