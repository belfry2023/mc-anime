# -*- coding: utf-8 -*-
"""剧情指路修复：
1) HUD 每 2 秒提示目标方位（NPC / 未点的灯 / 结局碑 的距离与方向）
2) /mkwhere 打印真实坐标
3) 对话步自动给 NPC 加发光 + 头顶粒子（穿墙可见），NPC 丢了会自动补摆
4) 第二章「葬礼」不再要求走回去找人：合上/划完簿子后 5 秒自动开演
"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()
SEC = u'\u00a7'


def rep(old, new, cnt=1):
    global src
    assert old in src, 'ANCHOR MISS: ' + old[:70]
    src = src.replace(old, new, cnt)


helpers = u'''// ---------------- 指路（找不到人 / 找不到灯的时候用） ----------------
function mkDir(p, x, z) {
  var dx = x - p.x
  var dz = z - p.z
  if (Math.abs(dx) < 1 && Math.abs(dz) < 1) return '脚下'
  var ns = dz < -1 ? '北' : (dz > 1 ? '南' : '')
  var ew = dx < -1 ? '西' : (dx > 1 ? '东' : '')
  if (ns && ew) {
    if (Math.abs(dz) > Math.abs(dx) * 2.2) ew = ''
    else if (Math.abs(dx) > Math.abs(dz) * 2.2) ns = ''
  }
  return ns + ew
}

function mkRangeTo(p, x, y, z) {
  var dx = x - p.x, dy = y - p.y, dz = z - p.z
  return Math.round(Math.sqrt(dx * dx + dy * dy + dz * dz))
}

function mkNearestUnlitLamp(p) {
  var best = null
  for (var i = 0; i < 4; i++) {
    var pos = null
    try { pos = mkGetPos(p, 'lamp' + i) } catch (e) { }
    if (!pos) continue
    var lit = false
    try { lit = String(p.level.getBlock(pos.x, pos.y, pos.z).id) === 'minecraft:sea_lantern' } catch (e2) { }
    if (lit) continue
    var r = mkRangeTo(p, pos.x, pos.y, pos.z)
    if (!best || r < best.r) best = { x: pos.x, y: pos.y, z: pos.z, r: r }
  }
  return best
}

function mkNearestEndingPos(p) {
  var keys = ['a', 'b', 'c', 'd']
  var best = null
  for (var i = 0; i < keys.length; i++) {
    var pos = null
    try { pos = mkGetPos(p, 'end' + keys[i]) } catch (e) { }
    if (!pos) continue
    var r = mkRangeTo(p, pos.x, pos.y, pos.z)
    if (!best || r < best.r) best = { x: pos.x, y: pos.y, z: pos.z, r: r }
  }
  return best
}

function mkTargetHint(p, s) {
  if (!s) return u_code8
  try {
    if (s.type === 'talk') {
      var npc = mkNearestNpc(p, 96)
      if (!npc) return u_code7 + '（没找到人——等两秒，会有人过来）'
      var nm = '有人'
      try { nm = String(npc.getName().getString()) } catch (e) { }
      return u_code7 + '（' + nm + ' 在 ' + mkRangeTo(p, npc.x, npc.y, npc.z) + ' 格 · ' + mkDir(p, npc.x, npc.z) + '）'
    }
    if (s.type === 'light') {
      var lamp = mkNearestUnlitLamp(p)
      if (!lamp) return u_code7 + '（四盏都亮了）'
      return u_code7 + '（没亮的灯还差 ' + (s.n - mkNum(p, 'lamps')) + ' 盏 · 最近一盏 ' + lamp.r + ' 格 · ' + mkDir(p, lamp.x, lamp.z) + '）'
    }
    if (s.type === 'ledger') return u_code7 + '（主手拿名字簿：右键＝合上；潜行+右键＝划名）'
    if (s.type === 'ending') {
      var end = mkNearestEndingPos(p)
      if (!end) return u_code7
      return u_code7 + '（最近的碑 ' + end.r + ' 格 · ' + mkDir(p, end.x, end.z) + u_code7 + '，站过去按 ; ）'
    }
    if (s.type === 'boss') return u_code7 + '（她在钟楼那边，20 格内会自动找上你）'
  } catch (err) { }
  return ''
}

// 对话/结局步骤：给 NPC 打发光 + 头顶粒子，丢了就补摆
function mkPointAt(p) {
  var s = mkCurStep(p)
  if (!s) return
  if (s.type !== 'talk' && s.type !== 'ledger') return
  var dim = String(p.level.dimension)
  try { p.server.runCommandSilent('execute in ' + dim + ' run effect give @e[tag=mk_story_npc,limit=12] minecraft:glowing 4 0 true') } catch (e) { }
  try { p.server.runCommandSilent('execute in ' + dim + ' run particle minecraft:end_rod @e[tag=mk_story_npc,limit=12] ~ ~2.3 ~ 0.15 0.15 0.15 0.01 3 normal') } catch (e2) { }
  if (s.type === 'talk' && !mkNearestNpc(p, 96) && !mkFlag(p, 'npcRespawn')) {
    mkSetFlag(p, 'npcRespawn')
    try { mkSpawnNpcs(p) } catch (e3) { }
  }
}

''' + u'''function mkHud(p) {'''

rep(u'function mkHud(p) {', helpers)

# HUD 带上方位提示
rep(u"""  p.server.runCommandSilent('title ' + p.username + ' actionbar {"text":' + JSON.stringify('\u00a7e\u25b8 ' + s.text + prog) + ',"color":"yellow"}')""",
    u"""  var hint = ''
  try { hint = mkTargetHint(p, s) } catch (eHint) { }
  p.server.runCommandSilent('title ' + p.username + ' actionbar {"text":' + JSON.stringify('\u00a7e\u25b8 ' + s.text + prog + hint) + ',"color":"yellow"}')""")

# /mkwhere 给真实坐标
rep(u"""  simple('mkwhere', function (p) {
    p.tell('\u00a77你脚下就是现场。这一幕不需要赶路——东西会来找你。')
  })""",
    u"""  simple('mkwhere', function (p) {
    var c = mkChapter(p)
    if (!c) { p.tell('\u00a77四幕都结束了。去四块碑前按 ; 选结局。'); return }
    var s = c.steps[mkStep(p)]
    if (!s) { p.tell('\u00a77这一幕正在收尾，等一会儿。'); return }
    p.tell('\u00a76' + c.name + ' \u00a78· 你现在要做的是：')
    p.tell('\u00a7f\u00a7e' + s.text)
    var hint = mkTargetHint(p, s)
    if (hint) p.tell(hint)
    if (s.type === 'talk') {
      var n = mkNearestNpc(p, 128)
      if (n) p.tell('\u00a77坐标：X ' + Math.floor(n.x) + ' Y ' + Math.floor(n.y) + ' Z ' + Math.floor(n.z))
    } else if (s.type === 'light') {
      var lamp = mkNearestUnlitLamp(p)
      if (lamp) p.tell('\u00a77最近没亮的灯：X ' + lamp.x + ' Y ' + lamp.y + ' Z ' + lamp.z)
    } else if (s.type === 'ending') {
      var en = mkNearestEndingPos(p)
      if (en) p.tell('\u00a77最近的碑：X ' + en.x + ' Y ' + en.y + ' Z ' + en.z + '\u00a77（走过去按 ; ）')
    }
  })""")

# 葬礼：簿子处理完自动开演
rep(u"""    mkSetStep(p, 2)
    mkHud(p)
    return""",
    u"""    mkSetStep(p, 2)
    mkHud(p)
    mkAutoFuneral(p)
    return""")

rep(u"""  mkSay(p, '\u00a77你写下「' + name + '」，然后有一瞬间想不起自己写的是谁。')
  mkSetStep(p, 2)
  mkHud(p)""",
    u"""  mkSay(p, '\u00a77你写下「' + name + '」，然后有一瞬间想不起自己写的是谁。')
  mkSetStep(p, 2)
  mkHud(p)
  mkAutoFuneral(p)""")

rep(u'function mkLedger(p, name) {',
    u"""// 簿子处理完 → 过几秒自动开演葬礼（不用再走回去找人）
function mkAutoFuneral(p) {
  mkLater(p.server, 100, function () {
    try {
      var st = mkCurStep(p)
      if (!st || st.type !== 'talk' || st.node !== 'ch2_funeral') return
      mkWriteAll(p, 'mkTalkKey', 'str', String(mkStage(p)) + '_' + String(mkStep(p)))
      mkSay(p, '\u00a77（你回到营地的时候，那儿已经围了一圈人。）')
      mkShowNode(p, 'ch2_funeral')
    } catch (err) { console.error('[MKSTORY] funeral: ' + err) }
  })
}

function mkLedger(p, name) {""")

# tick 里加发光标记
rep(u"""    try { mkAutoTalk(p) } catch (e2) { }""",
    u"""    try { mkAutoTalk(p) } catch (e2) { }
    try { mkPointAt(p) } catch (e4) { }""")

src = src.replace('u_code7', SEC + '7').replace('u_code8', SEC + '8')
io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('patched guide/funeral')
