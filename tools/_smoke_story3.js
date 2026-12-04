// 全流程冒烟测试（无指令玩法）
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

function makePlayer() {
  const data = makeData();
  const p = {
    _msgs: [],
    x: 0, y: 64, z: 0,
    username: 'Tester',
    persistentData: data,
    boundingBox: { inflate() { return {}; } },
    tell(m) { p._msgs.push(String(m && m.getString ? m.getString() : m)); },
    sendSystemMessage(m) { p._msgs.push(String(m && m.getString ? m.getString() : m)); },
    give(it) { p._msgs.push('[give] ' + (it && it.id)); },
    inventory: { getSlots: () => 36, getStackInSlot: (i) => (i === 0 ? { id: 'minecraft:nether_star', count: 1 } : null) },
    mainHandItem: { id: 'minecraft:written_book', count: 1 },
    getMainHandItem() { return p.mainHandItem; },
    isShiftKeyDown() { return !!p._sneak; },
    _sneak: false,
    distanceToEntity() { return 3; },
    level: null, server: null
  };
  return p;
}

const p = makePlayer();
p.server = {
  runCommandSilent: (c) => { cmds.push(c); },
  players: [p],
  tickCount: 0,
  playerList: { getPlayer: () => p }
};
p.level = {
  dimension: 'minecraft:overworld',
  getServer: () => p.server,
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
p.server.getLevel = () => p.level;

const file = process.argv[2] || path.join('game', '.minecraft', 'kubejs', 'server_scripts', 'story.js');
const code = fs.readFileSync(file, 'utf8');

const exportNames = ['mkStartChapter', 'mkCurStep', 'mkShowNode', 'mkPick', 'mkAct', 'mkLightUp', 'mkPlaceLamps',
  'mkTryLightBlock', 'mkSpawnWitch', 'mkEnding', 'mkPlaceEndings', 'mkTryEndingBlock', 'mkTryLedger', 'mkLedger',
  'mkAutoStart', 'mkAutoTalk', 'mkCheckObjective', 'mkD', 'mkStage', 'mkStep', 'mkSetStep', 'mkSetStage',
  'mkNum', 'mkFlag', 'mkSpawnNpcs', 'mkTrySpawnWitch', 'mkFinishChapter', 'mkHud', 'mkQueueTick'];

const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'PlayerEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
);
let api;
try {
  api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
    global.EntityEvents, global.PlayerEvents, global.Item, global.NBT, global.Text, console);
  console.log('LOAD OK');
} catch (e) {
  console.log('LOAD FAILED:', e.message);
  process.exit(1);
}

function advance(ticks) {
  p.server.tickCount += (ticks || 200);
  api.mkQueueTick(p.server);
}

function flush(tag) {
  const m = p._msgs.splice(0);
  const txt = m.length ? m.slice(-3).map((x) => String(x).replace(/§./g, '').slice(0, 60)).join(' ⏎ ') : '(无输出)';
  console.log('  [' + tag + '] ' + txt);
}

console.log('\n== 1) 登录自动开场 ==');
captured.loggedIn.forEach((fn) => fn({ player: p }));
flush('login');
advance(200); flush('queue');
console.log('  stage/step =', api.mkStage(p), '/', api.mkStep(p), ' 节点 =', api.mkD(p).getString('mkNode'));

console.log('\n== 2) 对话 → 去点灯 ==');
api.mkPick(p, 2); flush('pick2');
console.log('  step =', api.mkStep(p));
const lampCmds = cmds.filter((c) => /setblock .* minecraft:lantern/.test(c));
console.log('  摆了灯 =', lampCmds.length, '盏');

console.log('\n== 3) 右键点灯 ==');
const rc = captured.rightClick[0];
lampCmds.forEach((c, idx) => {
  const m = c.match(/setblock (-?\d+) (-?\d+) (-?\d+)/);
  p.server.tickCount += 25;
  rc({ player: p, block: { x: parseInt(m[1]), y: parseInt(m[2]), z: parseInt(m[3]) }, cancel() { } });
  console.log('  第 ' + (idx + 1) + ' 盏 → lamps=' + api.mkNum(p, 'lamps') + ' step=' + api.mkStep(p));
});
flush('light');

console.log('\n== 4) 击杀缄默者 ==');
api.mkD(p).putInt('mkN_kills_mk_silent', 4);
api.mkCheckObjective(p); flush('kill4');
console.log('  step =', api.mkStep(p), ' 节点 =', api.mkD(p).getString('mkNode'));

console.log('\n== 5) 复命 ==');
api.mkD(p).putString('mkTalkKey', '');
api.mkAutoTalk(p); flush('autotalk');
api.mkPick(p, 1); flush('pick1');
console.log('  stage/step =', api.mkStage(p), '/', api.mkStep(p));

console.log('\n== 6) 第二幕 ==');
advance(200); flush('autoNext');
console.log('  节点 =', api.mkD(p).getString('mkNode'));
api.mkPick(p, 1); flush('hateNo');
api.mkPick(p, 1); flush('getBook');
console.log('  step =', api.mkStep(p));
p._sneak = false; api.mkTryLedger(p); flush('ledger-right');
console.log('  step =', api.mkStep(p), ' mercy =', api.mkFlag(p, 'mercy'));

console.log('\n== 7) 第三幕 ==');
api.mkD(p).putString('mkTalkKey', '');
api.mkAutoTalk(p); flush('funeral');
api.mkPick(p, 1); flush('finishCh2');
advance(200); flush('autoNext3');
console.log('  节点 =', api.mkD(p).getString('mkNode'));
['graves', 'mira', 'rin'].forEach((n, i) => {
  api.mkPick(p, 1); api.mkD(p).putString('mkTalkKey', '');
  api.mkAutoTalk(p); api.mkPick(p, 1);
  flush('ch3-' + n);
});
console.log('  step =', api.mkStep(p), ' 梦魇 =', entities.filter((e) => e.tags.contains('mk_nightmare')).length);

console.log('\n== 8) 第四幕 ==');
api.mkD(p).putInt('mkN_kills_mk_nightmare', 6);
api.mkCheckObjective(p); flush('nightmare6');
advance(200); flush('autoNext4');
console.log('  节点 =', api.mkD(p).getString('mkNode'));
api.mkPick(p, 1); flush('afterZhao');
advance(200); flush('queue');
console.log('  魔女 =', entities.filter((e) => e.tags.contains('mk_witch')).length);
console.log('  bossbar =', cmds.filter((c) => /bossbar add/.test(c))[0] || '(无)');

console.log('\n== 9) 魔女死亡 → 立碑 ==');
const witch = entities.filter((e) => e.tags.contains('mk_witch'))[0];
if (witch) {
  captured.death.forEach((fn) => fn({ entity: witch, source: { player: p } }));
  advance(60);
  flush('witch-death');
}
console.log('  step =', JSON.stringify(api.mkCurStep(p)).slice(0, 80));
const endCmds = cmds.filter((c) => /setblock/.test(c) && /(stone_bricks|copper_block|sea_lantern|lantern)/.test(c));
console.log('  碑命令 =', endCmds.length);
const last = endCmds[endCmds.length - 1];
if (last) {
  const m = last.match(/setblock (-?\d+) (-?\d+) (-?\d+)/);
  rc({ player: p, block: { x: parseInt(m[1]), y: parseInt(m[2]), z: parseInt(m[3]) }, cancel() { } });
  flush('ending-click');
  console.log('  stage =', api.mkStage(p), ' 刻痕 =', api.mkNum(p, 'loops'));
}

console.log('\n== 汇总 ==', ' 命令总数 =', cmds.length);
process.exit(0);
