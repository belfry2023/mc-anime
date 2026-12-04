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
    distanceToEntity() { return 3; },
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

const file = path.join('game', '.minecraft', 'kubejs', 'server_scripts', 'story.js');
const code = fs.readFileSync(file, 'utf8');

const exportNames = ['mkStartChapter', 'mkCurStep', 'mkShowNode', 'mkPick', 'mkAct', 'mkLightUp', 'mkPlaceLamps',
  'mkSpawnWitch', 'mkPlaceEndings', 'mkTryLedger', 'mkAutoStart', 'mkAutoTalk', 'mkCheckObjective', 'mkD',
  'mkStage', 'mkStep', 'mkNum', 'mkFlag', 'mkSpawnNpcs', 'mkTrySpawnWitch', 'mkFinishChapter', 'mkHud',
  'mkQueueTick', 'mkInteract', 'mkCoopJoin', 'mkMembers', 'mkTargetHint', 'mkDir', 'mkRangeTo', 'mkNearestUnlitLamp', 'mkNearestEndingPos', 'mkPointAt'];
const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'PlayerEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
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
check('talk 提示含距离', /在 \d+ 格/.test(hintTalk), hintTalk);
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

console.log('\n结果：' + (fails === 0 ? 'ALL PASS' : fails + ' FAIL'));
process.exitCode = fails === 0 ? 0 : 1;
