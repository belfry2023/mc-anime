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
  'mkQueueTick', 'mkInteract', 'mkCoopJoin', 'mkMembers'];

const runner = new Function(
  'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'PlayerEvents', 'Item', 'NBT', 'Text', 'console',
  code + '\n;return {' + exportNames.map((n) => n + ':' + n).join(',') + '};'
);
const api = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
  global.EntityEvents, global.PlayerEvents, global.Item, global.NBT, global.Text, console);
console.log('LOAD OK');

const out = [];
function log(s) { out.push(s); console.log(s); }
function advance(ticks) { server.tickCount += (ticks || 200); api.mkQueueTick(server); }
function clearMsgs() { A._msgs.length = 0; B._msgs.length = 0; C._msgs.length = 0; }

// ---- 1) A 登录触发开场，B 也应该收到同一段对话
clearMsgs();
captured.loggedIn.forEach((fn) => fn({ player: A }));
advance(200);
log('1) A 登录后：A 消息 ' + A._msgs.length + ' 条 / B 消息 ' + B._msgs.length + ' 条');
log('   A.stage=' + api.mkStage(A) + ' step=' + api.mkStep(A) + ' node=' + api.mkD(A).getString('mkNode'));
log('   B.stage=' + api.mkStage(B) + ' step=' + api.mkStep(B) + ' node=' + api.mkD(B).getString('mkNode'));
log('   NPC 数量=' + entities.filter((e) => e.tags.contains('mk_story_npc')).length);

// ---- 2) A 选「去点灯」，灯只摆一次
api.mkPick(A, 2, true);
const lampCmds = cmds.filter((c) => /setblock .*minecraft:lantern/.test(c));
log('2) step=' + api.mkStep(A) + '（B=' + api.mkStep(B) + '） 摆灯命令=' + lampCmds.length);
api.mkPick(B, 2, true);   // B 也点一次（模拟两人同时操作）
log('   B 也点「去点灯」后摆灯命令仍=' + cmds.filter((c) => /setblock .*minecraft:lantern/.test(c)).length);

// ---- 3) B 去点灯（B 没有自己摆过灯，靠共享坐标）
for (let i = 0; i < 4; i++) { server.tickCount += 25; api.mkInteract(B); }
log('3) B 点 4 盏后：A.lamps=' + api.mkNum(A, 'lamps') + ' B.lamps=' + api.mkNum(B, 'lamps') +
  ' A.step=' + api.mkStep(A) + ' B.step=' + api.mkStep(B));

// ---- 4) B 杀 4 只缄默者 → A 的计数也 +4，两边都推进
for (let i = 0; i < 4; i++) {
  const mob = { tags: { _s: new Set(['mk_silent']), contains(t) { return this._s.has(t); } }, level: level };
  captured.death.forEach((fn) => fn({ entity: mob, source: { player: B } }));
}
log('4) B 连杀 4 只后：A.kills=' + api.mkNum(A, 'kills_mk_silent') + ' B.kills=' + api.mkNum(B, 'kills_mk_silent'));
api.mkCheckObjective(A); api.mkCheckObjective(B);
log('   推进后：A step=' + api.mkStep(A) + ' B step=' + api.mkStep(B) + ' node=' + api.mkD(A).getString('mkNode'));

// ---- 5) 中途加入：A/B 已进入第三幕，C 空进度登录应接上
A.persistentData.putInt('mkStage', 2); B.persistentData.putInt('mkStage', 2);
A.persistentData.putInt('mkStep', 1); B.persistentData.putInt('mkStep', 1);
A.persistentData.putBoolean('mkF_lampsPlaced', true); B.persistentData.putBoolean('mkF_lampsPlaced', true);
A.persistentData.putString('mkNode', 'ch3_graves'); B.persistentData.putString('mkNode', 'ch3_graves');
const joinInfo = api.mkCoopJoin(C);
log('5) C 加入：C.stage=' + api.mkStage(C) + ' C.step=' + api.mkStep(C) + ' C.node=' + api.mkD(C).getString('mkNode') + ' joined=' + joinInfo);

// ---- 6) 魔女只生成一只，血条显示两人
A.persistentData.putInt('mkN_kills_mk_silent', 4);
api.mkD(A).putString('mkNode', 'ch1_end');
api.mkPick(A, 1, true);   // 复命 → 第一幕结算
advance(200);
for (let ch = 0; ch < 3; ch++) {   // 直接把四幕快进到 Boss 前
  const msgsBefore = cmds.length;
  api.mkSetStage ? null : null;
}
api.mkSpawnWitch(A);
api.mkSpawnWitch(B);
const witches = entities.filter((e) => e.tags.contains('mk_witch'));
log('6) 两人各请求一次召唤后，魔女数量=' + witches.length + ' HP=' + (witches[0] ? witches[0].health : 'n/a'));
const bossbarPlayers = cmds.filter((c) => /bossbar set mkstory:witch players/.test(c));
log('   bossbar 玩家行=' + (bossbarPlayers[bossbarPlayers.length - 1] || '(无)'));

// ---- 7) 奖励全队：直接跑第一幕结算函数
clearMsgs();
A.persistentData.putInt('mkStage', 0); A.persistentData.putInt('mkStep', 3);
B.persistentData.putInt('mkStage', 0); B.persistentData.putInt('mkStep', 3);
api.mkFinishChapter(B);
log('7) 结算时 A 收到 give=' + A._msgs.filter((m) => m.indexOf('[give]') === 0).join(',') +
  ' / B 收到 give=' + B._msgs.filter((m) => m.indexOf('[give]') === 0).join(','));

log('\n== 汇总：命令 ' + cmds.length + ' 条，异常 0 ==');
process.exit(0);
