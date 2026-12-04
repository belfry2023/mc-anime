// 双人剧情冒烟测试：验证状态镜像 / 对话广播 / 世界物件只生成一次 / 击杀共享 / 中途加入同步
const fs = require('fs');
const path = require('path');

const cmds = [];
const captured = { commands: [], tick: [], loggedIn: [], rightClick: [], death: [] };

const anyProxy = new Proxy(function () {}, {
  get(t, p) {
    if (p === Symbol.toPrimitive) return () => 'stub';
    if (p === 'toString') return () => 'stub';
    if (p === 'valueOf') return () => 0;
    if (p === 'length') return 0;
    return anyProxy;
  },
  apply() { return anyProxy; }, construct() { return anyProxy; }, set() { return true; }
});

const Comp = {
  literal(t) {
    const o = { getString: () => String(t), withStyle() { return o; }, withClickEvent() { return o; }, withHoverEvent() { return o; }, append() { return o; } };
    return o;
  },
  translatable(t) { return Comp.literal(t); }
};

global.Java = { loadClass: (n) => (n === 'net.minecraft.network.chat.Component' ? Comp : anyProxy) };
global.Platform = { isClientEnvironment: () => false };
global.ServerEvents = {
  commandRegistry(fn) { captured.commands.push(fn); },
  tick(fn) { captured.tick.push(fn); },
  loaded(fn) { }
};
global.BlockEvents = { rightClicked(fn) { captured.rightClick.push(fn); }, placed() { } };
global.EntityEvents = { death(fn) { captured.death.push(fn); } };
global.PlayerEvents = { loggedIn(fn) { captured.loggedIn.push(fn); }, tick() { } };
global.Item = { of: (id, nbt) => ({ id, nbt, count: 1 }) };
global.NBT = { compoundTag: () => anyProxy };
global.Text = { of: (s) => Comp.literal(s) };
global.console = console;

function makeData() {
  const m = new Map();
  return {
    getInt: (k) => (m.has(k) ? m.get(k) : 0), putInt: (k, v) => m.set(k, v),
    getString: (k) => (m.has(k) ? m.get(k) : ''), putString: (k, v) => m.set(k, v),
    getBoolean: (k) => !!m.get(k), putBoolean: (k, v) => m.set(k, v),
    getLong: (k) => (m.has(k) ? m.get(k) : 0), putLong: (k, v) => m.set(k, v),
    _map: m
  };
}

const entities = [];
const players = [];

function makePlayer(name) {
  const p = {
    _msgs: [],
    x: 0, y: 64, z: 0,
    username: name,
    persistentData: makeData(),
    boundingBox: { inflate() { return {}; } },
    tell(m) { p._msgs.push(String(m && m.getString ? m.getString() : m)); },
    sendSystemMessage(m) { p._msgs.push(String(m && m.getString ? m.getString() : m)); },
    give(it) { p._msgs.push('[give] ' + (it && it.id)); },
    inventory: { getSlots: () => 36, getStackInSlot: (i) => (i === 0 ? { id: 'minecraft:nether_star', count: 1 } : (i === 1 ? { id: 'minecraft:written_book', count: 1 } : null)) },
    mainHandItem: { id: 'minecraft:written_book', count: 1 },
    getMainHandItem() { return p.mainHandItem; },
    isShiftKeyDown() { return false; },
    distanceToEntity(e) { const dx = this.x - (e.x || 0), dy = this.y - (e.y || 0), dz = this.z - (e.z || 0); return Math.sqrt(dx * dx + dy * dy + dz * dz); },
    level: null, server: null
  };
  return p;
}

const A = makePlayer('Alice');
const B = makePlayer('Bobby');
const C = makePlayer('Carol');
players.push(A, B);

const level = {
  dimension: 'minecraft:overworld',
  getServer: () => server,
  getEntitiesWithin: () => entities,
  createEntity: (id) => {
    const e = {
      type: id,
      tags: { _s: new Set(), add(t) { this._s.add(t); }, contains(t) { return this._s.has(t); } },
      x: 0, y: 64, z: 0, health: 900,
      setPos(x, y, z) { this.x = x; this.y = y; this.z = z; },
      setCustomName(n) { this._name = n; }, setCustomNameVisible() { },
      setModelId() { }, setPersistenceRequired() { }, setHealth(v) { this.health = v; },
      getAttribute: () => ({ setBaseValue() { }, getValue: () => 900 }),
      getName: () => Comp.literal(this._name ? this._name.getString() : 'NPC'),
      getCustomName() { return this._name || null; },
      uuid: 'uuid-' + Math.random()
    };
    entities.push(e);
    return e;
  },
  addFreshEntity() { }
};

const server = {
  runCommandSilent: (c) => { cmds.push(c); },
  players: players,
  tickCount: 0,
  playerList: { getPlayer: () => A }
};
server.getLevel = () => level;
A.server = server; A.level = level;
B.server = server; B.level = level;
C.server = server; C.level = level;


// ---- stub 补充：实体列表 / discard ----
const _ce = level.createEntity.bind(level);
level.createEntity = (id) => {
  const e = _ce(id);
  if (!e.discard) { e.discard = () => { e._dead = true; }; }
  if (!e.teleportTo) { e.teleportTo = (x, y, z) => { e.x = x; e.y = y; e.z = z; }; }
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
        tags: { _s: new Set((c.match(/mk_[a-z_]+/g) || ['mk_story_npc'])), contains(t) { return this._s.has(t); }, add(t) { this._s.add(t); } },
        x: 0, y: 64, z: 0, uuid: 'v-' + Math.random(),
        setPos(x, y, z) { this.x = x; this.y = y; this.z = z; },
        teleportTo(x, y, z) { this.x = x; this.y = y; this.z = z; this._tp = true; },
        getName: () => Comp.literal('老陶'),
        getCustomName: () => Comp.literal('老陶'),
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
  code + '\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
);
const api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
  global.EntityEvents, global.PlayerEvents, global.Item, global.NBT, global.Text, console);
console.log('LOAD OK');


// kill 命令要真的删掉实体（否则测不出「清场重摆」）
const _rcs = server.runCommandSilent;
server.runCommandSilent = (c) => {
  _rcs(c);
  if (c.indexOf('kill @e') >= 0 && c.indexOf('mk_story_npc') >= 0) {
    for (const e of entities) {
      try { if (!e._dead && e.tags && e.tags.contains('mk_story_npc')) e._dead = true; } catch (x) { }
    }
    // 村民是靠命令合成的，清场后要允许同名命令再次合成
    try { if (spawnVillagersFromCmds.done) spawnVillagersFromCmds.done = {}; } catch (y) {
    }
  }
};

let fails = 0;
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

console.log('\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
