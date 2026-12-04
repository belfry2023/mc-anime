// KubeJS 冒烟测试：用 stub 环境加载 story.js，检查
//   1) 顶层执行不抛异常
//   2) 命令注册无重复
//   3) 事件回调能注册
const fs = require('fs');
const path = require('path');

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

const captured = { commands: [], tick: 0, loaded: 0, rightClick: 0, death: 0 };

global.Java = {
  loadClass(name) {
    if (name === 'net.minecraft.network.chat.Component') {
      return { literal: (t) => ({ getString: () => String(t), text: String(t) }), translatable: (t) => ({ getString: () => t }) };
    }
    return anyProxy;
  }
};
global.Platform = { isClientEnvironment: () => false };
global.ServerEvents = {
  commandRegistry(fn) { captured.commands.push(fn); },
  tick(fn) { captured.tick++; },
  loaded(fn) { captured.loaded++; }
};
global.BlockEvents = { rightClicked(fn) { captured.rightClick++; } };
global.EntityEvents = { death(fn) { captured.death++; } };
global.Item = { of: (id, nbt) => ({ id, nbt }) };
global.NBT = { compoundTag: () => anyProxy };
global.Text = { of: (s) => ({ getString: () => String(s) }) };
global.console = console;

const file = process.argv[2] || path.join('game', '.minecraft', 'kubejs', 'server_scripts', 'story.js');
const code = fs.readFileSync(file, 'utf8');

try {
  // 模拟 KubeJS 的脚本作用域（用 Function 包一层，避免污染 global）
  const runner = new Function(
    'Java', 'Platform', 'ServerEvents', 'BlockEvents', 'EntityEvents', 'Item', 'NBT', 'Text', 'console',
    code + '\n;return typeof mkStatus === "function";'
  );
  const okFn = runner(global.Java, global.Platform, global.ServerEvents, global.BlockEvents,
    global.EntityEvents, global.Item, global.NBT, global.Text, console);
  console.log('load OK, mkStatus defined =', okFn);
} catch (e) {
  console.log('LOAD FAILED:', e && e.message);
  process.exit(1);
}

// 执行命令注册回调，收集命令名
const names = [];
const literalProxy = (name) => {
  const node = {
    executes(fn) { names.push(name); return node; },
    then() { return node; },
    requires() { return node; }
  };
  return node;
};
const fakeEvent = {
  commands: {
    literal: literalProxy,
    argument: () => literalProxy('ARG')
  },
  register(node) { /* node 已经通过 literal().executes() 记录 */ }
};

for (const reg of captured.commands) {
  try { reg(fakeEvent); } catch (e) { console.log('REGISTER FAILED:', e && e.message); process.exit(1); }
}

const dupes = names.filter((n, i) => names.indexOf(n) !== i);
console.log('commands =', names.length, '[' + names.join(', ') + ']');
console.log('duplicates =', dupes.length ? dupes.join(', ') : '(none)');
console.log('events: tick =', captured.tick, ' loaded =', captured.loaded, ' rightClick =', captured.rightClick, ' death =', captured.death);
process.exit(dupes.length ? 2 : 0);
