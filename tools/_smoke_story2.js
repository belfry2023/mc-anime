// 深入冒烟测试：用假 player / level / server 调用 story.js 的命令与 tick 回调
const fs = require('fs');
const path = require('path');

const log = [];
const cmds = [];

const anyProxy = new Proxy(function () {}, {
  get(t, p) {
    if (p === Symbol.toPrimitive) return () => 'stub';
    if (p === 'toString') return () => 'stub';
    if (p === 'valueOf') return () => 0;
    if (p === 'length') return 0;
    return anyProxy;
  },
  apply() { return anyProxy; },
  construct() { return anyProxy; },
  set() { return true; }
});

const Comp = {
  literal(t) {
    const o = {
      _t: String(t),
      getString() { return String(t); },
      withStyle() { return o; },
      withClickEvent() { return o; },
      withHoverEvent() { return o; },
      append() { return o; }
    };
    return o;
  },
  translatable(t) { return Comp.literal(t); }
};

global.Java = { loadClass: (n) => (n === 'net.minecraft.network.chat.Component' ? Comp : anyProxy) };
global.Platform = { isClientEnvironment: () => false };
const captured = { commands: [], tick: [], loaded: [] };
global.ServerEvents = {
  commandRegistry(fn) { captured.commands.push(fn); },
  tick(fn) { captured.tick.push(fn); },
  loaded(fn) { captured.loaded.push(fn); }
};
global.BlockEvents = { rightClicked() {} };
global.EntityEvents = { death() {} };
global.Item = { of: (id, nbt) => ({ id, nbt }) };
global.NBT = { compoundTag: () => anyProxy };
global.Text = { of: (s) => Comp.literal(s) };
global.console = console;

function makeData() {
  const m = new Map();
  return {
    getInt: (k) => (m.has(k) ? m.get(k) : 0),
    putInt: (k, v) => m.set(k, v),
    getString: (k) => (m.has(k) ? m.get(k) : ''),
    putString: (k, v) => m.set(k, v),
    getBoolean: (k) => !!m.get(k),
    putBoolean: (k, v) => m.set(k, v),
    getLong: (k) => (m.has(k) ? m.get(k) : 0),
    putLong: (k, v) => m.set(k, v),
    put: (k, v) => m.set(k, v),
    _map: m
  };
}

function makePlayer() {
  const data = makeData();
  const p = {
    _msgs: [],
    x: 0, y: 64, z: 0,
    username: 'Tester',
    persistentData: data,
    boundingBox: { inflate() { return { _b: true }; } },
    tell(msg) { p._msgs.push(String(msg && msg._t ? msg._t : msg)); },
    sendActionBar(msg) { p._msgs.push('[bar] ' + String(msg && msg._t ? msg._t : msg)); },
    give(item) { p._msgs.push('[give] ' + (item && item.id)); },
    addItem() { },
    inventory: { getSlots: () => 36, getStackInSlot: () => null, count: () => 0 },
    mainHandItem: null,
    name: Comp.literal('Tester'),
    getMainHandItem() { return null; },
    level: null,
    server: null
  };
  return p;
}

function makeLevel(player) {
  return {
    dimension: 'minecraft:overworld',
    getServer: () => player.server,
    getEntitiesWithin: () => [],
    getBlock: () => ({ id: 'minecraft:stone' }),
    getBlockState: () => ({ getBlock: () => ({ id: 'minecraft:stone' }), isAir: () => false }),
    playSound: () => { },
    addFreshEntity: () => { },
    createEntity: () => ({
      tags: { add() { }, contains: () => false },
      setPos() { }, setCustomName() { }, setCustomNameVisible() { },
      setPersistenceRequired() { }, setModelId() { },
      getAttribute: () => ({ setBaseValue() { }, getValue: () => 900 }),
      setHealth() { }, health: 900, level: null, x: 0, y: 64, z: 0
    })
  };
}

const file = process.argv[2] || path.join('game', '.minecraft', 'kubejs', 'server_scripts', 'story.js');
const code = fs.readFileSync(file, 'utf8');
const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\n;return { mkStatus: mkStatus, mkHud: mkHud };'
);
let api;
try {
  api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
    global.EntityEvents, global.Item, global.NBT, global.Text, console);
} catch (e) {
  console.log('LOAD FAILED:', e.message);
  process.exit(1);
}

// 命令注册：捕获 name -> handler
const handlers = {};
const litNode = (name) => {
  const node = { executes(fn) { handlers[name] = fn; return node; }, then() { return node; }, requires() { return node; } };
  return node;
};
const ev = { commands: { literal: litNode, argument: () => litNode('ARG') }, register() { } };
captured.commands.forEach((r) => r(ev));

const p = makePlayer();
p.server = { runCommandSilent: (c) => cmds.push(c), players: [p], playerList: { getPlayer: () => p } };
p.level = makeLevel(p);
p.server.getLevel = () => p.level;

function run(name, extra) {
  const fn = handlers[name];
  if (!fn) { console.log('MISSING HANDLER ' + name); return; }
  const ctx = { source: { playerOrException: p, player: p, server: p.server } };
  try {
    fn(ctx);
    const msgs = p._msgs.splice(0).join(' | ');
    console.log('[' + name + '] OK  ' + (msgs ? msgs.slice(0, 160) : ''));
  } catch (e) {
    const msgs = p._msgs.splice(0).join(' | ');
    console.log('[' + name + '] THREW  ' + e.message + (msgs ? '  msgs=' + msgs.slice(0, 120) : ''));
  }
}

['mkstory', 'mkstart', 'mkstory', 'mknpc', 'mktalk', 'mkpick1', 'mknext1', 'mknext2', 'mkwhere', 'mkledger', 'mkmercy', 'mkboss', 'mkreset', 'mkendinga'].forEach((n) => run(n));

// tick 回调（HUD / 队列）
try {
  captured.tick.forEach((fn) => fn({ server: p.server, level: p.level }));
  console.log('[tick] OK, runCommandSilent 次数 =', cmds.length);
} catch (e) {
  console.log('[tick] THREW ' + e.message);
}

try { api.mkHud(p); console.log('[mkHud] OK'); } catch (e) { console.log('[mkHud] THREW ' + e.message); }

console.log('--- 生成的命令样本 ---');
cmds.slice(0, 12).forEach((c) => console.log('  ' + c));
process.exit(0);
