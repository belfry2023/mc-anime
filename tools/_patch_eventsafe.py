# -*- coding: utf-8 -*-
"""snipe_events.js：所有 Forge 事件转发都套一层 try/catch —— 脚本抛异常绝不允许崩存档"""
import io

PATH = r'game\.minecraft\kubejs\startup_scripts\snipe_events.js'
with io.open(PATH, 'r', encoding='utf-8', newline='') as f:
    src = f.read()
crlf = '\r\n' in src
text = src.replace('\r\n', '\n')

helper = '''// ── 安全转发：KubeJS 的 ForgeEvents 回调里一旦抛 Java 异常，会直接冒到事件总线
//    把整个存档 tick 崩掉（12-12 15:16/15:21 那次 'main_hand' 枚举崩就是这个原因）。
//    这里统一兜一层 try/catch，脚本再出问题也只是控制台一条报错。
function mkSafeForward(name, event) {
  try {
    var fn = global[name]
    if (typeof fn === 'function') fn(event)
  } catch (errForward) {
    try { console.error('[MKEVENT] ' + name + ' failed: ' + errForward) } catch (errLog) {}
  }
}

'''

pairs = [
    ("global.mkSnipePost(event)", "mkSnipePost"),
    ("global.mkSnipeLivingTick(event)", "mkSnipeLivingTick"),
    ("global.mkWomEquip(event)", "mkWomEquip"),
    ("global.mkWomInteract(event)", "mkWomInteract"),
    ("global.mkTaczMouse(event)", "mkTaczMouse"),
    ("global.mkTaczClientTick(event)", "mkTaczClientTick"),
    ("global.mkSquadKey(event)", "mkSquadKey"),
]
for old, name in pairs:
    assert old in text, 'missing ' + old
    text = text.replace(old, "mkSafeForward('%s', event)" % name, 1)

# helper 插到文件最开始（首个 ForgeEvents 之前）
first = 'ForgeEvents.onEvent('
idx = text.index(first)
text = text[:idx] + helper + text[idx:]

if crlf:
    text = text.replace('\n', '\r\n')
with io.open(PATH, 'w', encoding='utf-8', newline='') as f:
    f.write(text)
print('patched snipe_events.js: %d -> %d bytes' % (len(src), len(text)))
