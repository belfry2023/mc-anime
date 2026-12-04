# -*- coding: utf-8 -*-
"""给 story.js 加「键盘也能玩」的服务端支撑：
1) 对话选项开窗期（按数字键才算数，平时 1~9 不刷屏）
2) /mkact 通用交互（点灯 / 翻簿子 / 划名 / 听对话 / 选结局）
"""
import io

p = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(p, encoding='utf-8').read()

# ---------- 1) mkShowNode 里开启开窗期 ----------
old = """  if (node.options && node.options.length) {
    p.tell('\u00a78\u2014')
    for (var k = 0; k < node.options.length; k++) {
      mkClick(p, '\u00a77[' + (k + 1) + '] \u00a7f' + node.options[k].text, '/mkpick' + (k + 1))
    }
  }
}"""
new = """  if (node.options && node.options.length) {
    p.tell('\u00a78\u2014')
    for (var k = 0; k < node.options.length; k++) {
      mkClick(p, '\u00a77[' + (k + 1) + '] \u00a7f' + node.options[k].text, '/mkpick' + (k + 1))
    }
    mkExpectPick(p, 1200)
    p.tell('\u00a78（没有鼠标也没关系：直接按键盘上的数字键 \u00a7f1~\u00a78' + node.options.length + ' 选）')
  }
}

// 对话选项的“开窗期”：只有这期间按数字键才算选选项，避免平时按 1~9 刷屏
function mkExpectPick(p, ticks) {
  try { mkD(p).putLong('mkPickUntil', (p.server.tickCount | 0) + ticks) } catch (e) { }
}

function mkPickOpen(p) {
  var until = 0
  try { until = mkD(p).getLong('mkPickUntil') } catch (e) { until = 0 }
  return until > (p.server.tickCount | 0)
}

function mkPickClear(p) {
  try { mkD(p).putLong('mkPickUntil', 0) } catch (e) { }
}"""
assert old in s, 'mkShowNode options block not found'
s = s.replace(old, new, 1)

# ---------- 2) mkPick 静默 ----------
old2 = """function mkPick(p, n) {
  var id = mkD(p).getString('mkNode')
  var node = MK_NODES[id]
  if (!node || !node.options || !node.options[n - 1]) { p.tell('\u00a7c\u6ca1\u6709\u8fd9\u4e2a\u9009\u9879\u3002'); return }"""
new2 = """function mkPick(p, n, force) {
  if (!force && !mkPickOpen(p)) return
  var id = mkD(p).getString('mkNode')
  var node = MK_NODES[id]
  if (!node || !node.options || !node.options[n - 1]) {
    if (force) p.tell('\u00a7c\u6ca1\u6709\u8fd9\u4e2a\u9009\u9879\u3002')
    return
  }
  mkPickClear(p)"""
assert old2 in s, 'mkPick head not found'
s = s.replace(old2, new2, 1)

# ---------- 3) /mkpickN 强制 ----------
old3 = "  simple('mkpick' + n, function (p) { mkPick(p, n) })"
new3 = "  simple('mkpick' + n, function (p) { mkPick(p, n, true) })"
assert old3 in s, 'mkpick command not found'
s = s.replace(old3, new3, 1)

# ---------- 4) 通用交互 /mkact ----------
old4 = "  simple('mktalk', function (p) {"
interact = """  simple('mkact', function (p) { mkInteract(p) })
  simple('mktalk', function (p) {"""
assert old4 in s, 'mktalk command not found'
s = s.replace(old4, interact, 1)

# 在「灯 / 缄默者」段前面插入 mkInteract 及其配套
old5 = "// ---------------- \u706f / \u7f04\u9ed8\u8005 ----------------"
interact_impl = """// ---------------- 键盘交互（没有鼠标也能玩） ----------------
// 按 J：当前该做什么就做什么（走近 NPC 说话 / 点亮最近的灯 / 合上簿子 / 右键碑）
// Shift+J：潜行版（划名字）
function mkInteract(p) {
  var step = mkCurStep(p)
  if (!step) {
    p.tell('\\u00a77（现在没有需要做的事。往前走，看看有没有人在等你。）')
    return
  }
  var sneak = false
  try { sneak = !!p.isShiftKeyDown() } catch (e) { }
  if (step.type === 'talk') { mkAutoTalk(p, true); return }
  if (step.type === 'light') { mkInteractLight(p); return }
  if (step.type === 'ledger') {
    if (!sneak) {
      if (mkHasItem(p, 'minecraft:written_book')) { mkLedger(p, 'none') }
      else { p.tell('\\u00a77先拿着那本名字簿（在物品栏里），再按 J。') }
      return
    }
    var nm = mkEraseNearestName(p)
    if (!nm) { p.tell('\\u00a77附近没有可以划掉的名字。') ; return }
    mkLedger(p, nm)
    return
  }
  if (step.type === 'ending') { mkInteractEnding(p); return }
  if (step.type === 'kill') {
    var left = step.n - mkNum(p, 'kills_' + step.tag)
    p.tell('\\u00a77还有 ' + left + ' 只没清掉。它们会来找你。')
    return
  }
  if (step.type === 'boss') { p.tell('\\u00a77她就在钟楼里。别让她走出钟楼。') ; return }
  p.tell('\\u00a77（这一步不需要按键。）')
}

function mkDist2(p, x, y, z) {
  var dx = p.x - x, dy = p.y - y, dz = p.z - z
  return dx * dx + dy * dy + dz * dz
}

// 点亮离玩家最近的、还没点的那盏灯
function mkInteractLight(p) {
  var best = null, bestKey = null, bestD = 1e9
  for (var i = 0; i < 4; i++) {
    var pos = mkGetPos(p, 'lamp' + i)
    if (!pos) continue
    var d = mkDist2(p, pos.x, pos.y, pos.z)
    if (d < bestD) { bestD = d; best = pos; bestKey = 'lamp' + i }
  }
  if (!best) { p.tell('\\u00a77四盏灯都已经亮了。') ; return }
  if (bestD > 400) {
    p.tell('\\u00a77灯在 ' + Math.round(Math.sqrt(bestD)) + ' 格外。走近一点再按 J。')
    return
  }
  var dim = String(p.level.dimension)
  p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + best.x + ' ' + best.y + ' ' + best.z + ' minecraft:sea_lantern keep')
  mkD(p).putString('mkPos_' + bestKey, '')
  mkLightUp(p)
}

// 把最近的村民名字划成（ ），返回名字
function mkEraseNearestName(p) {
  var list = p.level.getEntitiesWithin(p.boundingBox.inflate(32))
  for (var i = 0; i < list.length; i++) {
    try {
      if (list[i].type !== 'minecraft:villager') continue
      var cn = list[i].getCustomName()
      var name = cn ? String(cn.getString()) : '\\u4e00\\u4e2a\\u6751\\u6c11'
      list[i].setCustomName(MKComp.literal('\\uff08 \\uff09'))
      list[i].setCustomNameVisible(true)
      return name
    } catch (e) { }
  }
  return null
}

// 右键（或按 J）四块碑中离你最近的那块
function mkInteractEnding(p) {
  var bestKey = null, bestD = 1e9
  for (var i = 0; i < MK_ENDING_BLOCKS.length; i++) {
    var key = MK_ENDING_BLOCKS[i].key
    var pos = mkGetPos(p, 'end' + key)
    if (!pos) continue
    var d = mkDist2(p, pos.x, pos.y, pos.z)
    if (d < bestD) { bestD = d; bestKey = key }
  }
  if (!bestKey) { p.tell('\\u00a77碑还没立起来。') ; return }
  if (bestD > 100) {
    p.tell('\\u00a77碑在 ' + Math.round(Math.sqrt(bestD)) + ' 格外。走近一点再按 J。')
    return
  }
  mkEnding(p, bestKey)
}

// ---------------- \u706f / \u7f04\u9ed8\u8005 ----------------"""
assert old5 in s, 'lamp section marker not found'
s = s.replace(old5, interact_impl, 1)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('patched story.js')
