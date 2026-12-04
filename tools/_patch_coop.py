# -*- coding: utf-8 -*-
"""双人/多人剧情：把剧情状态从「每人一份」改成「队伍共享」。
- 状态写入（stage/step/flag/num/pos/node/pick/talk）镜像给所有在线玩家
- 对话、旁白广播给全队
- 灯 / NPC / 结局碑 / 魔女只生成一次，坐标共享
- 击杀计数共享（谁杀都算）
- 奖励全队都有
- 后加入的玩家自动接上进度（Login 时从进度最高的队友同步）
"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
S = u'\u00a7'
src = io.open(P, encoding='utf-8', newline='').read()
orig_len = len(src)


def rep(old, new, cnt=1):
    global src
    assert old in src, 'ANCHOR MISS: ' + old[:60]
    src = src.replace(old, new, cnt)


# ---------------------------------------------------------------- 1) mkSay 广播
rep(u"function mkSay(p, text) { p.tell(text) }",
    u"""// 队伍：所有人都算「队友」（这是给 1~4 人小服写的）
function mkMembers(p) {
  var out = []
  try {
    var list = p.server.players
    for (var i = 0; i < list.length; i++) out.push(list[i])
  } catch (e) { }
  if (out.length === 0) out.push(p)
  return out
}

function mkWriteAll(p, key, kind, val) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) {
    try {
      var d = ms[i].persistentData
      if (kind === 'int') d.putInt(key, val)
      else if (kind === 'bool') d.putBoolean(key, val)
      else if (kind === 'str') d.putString(key, val)
      else if (kind === 'long') d.putLong(key, val)
    } catch (e) { }
  }
}

function mkSay(p, text) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { ms[i].tell(text) } catch (e) { } }
}

function mkGiveAll(p, st) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { ms[i].give(st) } catch (e) { } }
}

function mkXpAll(p, n) {
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) {
    try { ms[i].server.runCommandSilent('xp add ' + ms[i].username + ' ' + n + ' points') } catch (e) { }
  }
}""")

# ---------------------------------------------------------------- 2) 状态写入镜像
rep(u"function mkSetStage(p, n) { mkD(p).putInt('mkStage', n); mkD(p).putInt('mkStep', 0) }",
    u"""function mkSetStage(p, n) { mkWriteAll(p, 'mkStage', 'int', n); mkWriteAll(p, 'mkStep', 'int', 0) }""")

rep(u"function mkSetStep(p, n) { mkD(p).putInt('mkStep', n) }",
    u"""function mkSetStep(p, n) { mkWriteAll(p, 'mkStep', 'int', n) }""")

rep(u"function mkSetFlag(p, id) { mkD(p).putBoolean('mkF_' + id, true) }",
    u"""function mkSetFlag(p, id) { mkWriteAll(p, 'mkF_' + id, 'bool', true) }""")

rep(u"function mkAddNum(p, key, n) { mkD(p).putInt('mkN_' + key, mkNum(p, key) + n) }",
    u"""function mkAddNum(p, key, n) { mkWriteAll(p, 'mkN_' + key, 'int', mkNum(p, key) + n) }""")

rep(u"function mkNextLoop(p) { mkD(p).putInt('mkN_loops', mkLoops(p) + 1) }",
    u"""function mkNextLoop(p) { mkWriteAll(p, 'mkN_loops', 'int', mkLoops(p) + 1) }

// 后加入的玩家：从进度最高的队友那儿把剧情状态整份抄过来
var MK_COOP_INTS = ['mkStage', 'mkStep', 'mkN_lamps', 'mkN_loops', 'mkN_kills_mk_silent', 'mkN_kills_mk_nightmare', 'mkN_sacrificed']
var MK_COOP_BOOLS = ['mkF_autostart', 'mkF_npcPlaced', 'mkF_lampsPlaced', 'mkF_endingsPlaced', 'mkF_mercy', 'mkF_ledger']
var MK_COOP_STRS = ['mkNode', 'mkTalkKey', 'mkPos_lamp0', 'mkPos_lamp1', 'mkPos_lamp2', 'mkPos_lamp3',
  'mkPos_enda', 'mkPos_endb', 'mkPos_endc', 'mkPos_endd']

function mkCoopJoin(p) {
  try {
    var ms = mkMembers(p)
    var best = null
    for (var i = 0; i < ms.length; i++) {
      if (ms[i] === p) continue
      if (!best || mkStage(ms[i]) > mkStage(best)) best = ms[i]
    }
    if (!best || mkStage(best) <= mkStage(p)) return false
    var s = best.persistentData
    var d = p.persistentData
    for (var a = 0; a < MK_COOP_INTS.length; a++) { try { d.putInt(MK_COOP_INTS[a], s.getInt(MK_COOP_INTS[a])) } catch (e1) { } }
    for (var b = 0; b < MK_COOP_BOOLS.length; b++) { try { d.putBoolean(MK_COOP_BOOLS[b], s.getBoolean(MK_COOP_BOOLS[b])) } catch (e2) { } }
    for (var c = 0; c < MK_COOP_STRS.length; c++) { try { d.putString(MK_COOP_STRS[c], s.getString(MK_COOP_STRS[c])) } catch (e3) { } }
    try { d.putLong('mkPickUntil', 0) } catch (e4) { }
    var ch = mkChapter(p)
    mkSay(p, S7 + '（你接上了同伴的进度：' + (ch ? ch.name : '第四夜之后') + '）')
    mkHud(p)
    return true
  } catch (err) { console.error('[MKSTORY] coop join: ' + err) }
  return false
}""")
S7 = S + '7'

# ---------------------------------------------------------------- 3) 对话广播
start = src.index(u"function mkShowNode(p, id) {")
end = src.index(u"function mkExpectPick(p, ticks) {")
new_show = u"""function mkShowNodeTo(q, id) {
  var node = MK_NODES[id]
  if (!node) { q.tell(u_code_c + '没有这段对话：' + id); return }
  for (var i = 0; i < node.lines.length; i++) {
    q.tell(node.lines[i])
    if (node.lines[i].indexOf(u_code_7) !== 0 && i > 0) mkSound(q, 'minecraft:entity.villager.ambient', 0.4, 0.9 + i * 0.02)
  }
  if (node.options && node.options.length) {
    q.tell(u_code_8 + '……')
    for (var k = 0; k < node.options.length; k++) {
      mkClick(q, u_code_7 + '[' + (k + 1) + '] ' + u_code_f + node.options[k].text, '/mkpick' + (k + 1))
    }
    q.tell(u_code_8 + '（没有鼠标也能选：直接按数字键 ' + u_code_f + '1~' + node.options.length + u_code_8 + '；两个人都能按，先按的算）')
  }
}

// 剧情对话：同时给队伍里每个在线玩家
function mkShowNode(p, id) {
  var node = MK_NODES[id]
  if (!node) { mkSay(p, u_code_c + '没有这段对话：' + id); return }
  mkWriteAll(p, 'mkNode', 'str', id)
  var ms = mkMembers(p)
  for (var i = 0; i < ms.length; i++) { try { mkShowNodeTo(ms[i], id) } catch (e) { } }
  mkExpectPick(p, 1200)
}

"""
new_show = (new_show
            .replace('u_code_c', S + 'c')
            .replace('u_code_7', S + '7')
            .replace('u_code_8', S + '8')
            .replace('u_code_f', S + 'f'))
src = src[:start] + new_show + src[end:]

# ---------------------------------------------------------------- 4) 选项窗口 / 坐标 / talkKey 镜像
rep(u"  try { mkD(p).putLong('mkPickUntil', (p.server.tickCount | 0) + ticks) } catch (e) { }",
    u"  try { mkWriteAll(p, 'mkPickUntil', 'long', (p.server.tickCount | 0) + ticks) } catch (e) { }")
rep(u"  try { mkD(p).putLong('mkPickUntil', 0) } catch (e) { }",
    u"  try { mkWriteAll(p, 'mkPickUntil', 'long', 0) } catch (e) { }")
rep(u"function mkSetPos(p, key, x, y, z) { mkD(p).putString('mkPos_' + key, x + ',' + y + ',' + z) }",
    u"function mkSetPos(p, key, x, y, z) { mkWriteAll(p, 'mkPos_' + key, 'str', x + ',' + y + ',' + z) }")
rep(u"  if (!force) mkD(p).putString('mkTalkKey', key)",
    u"  if (!force) mkWriteAll(p, 'mkTalkKey', 'str', key)")

# ---------------------------------------------------------------- 5) 世界物件只生成一次
rep(u"function mkPlaceLamps(p) {",
    u"""function mkPlaceLamps(p) {
  if (mkFlag(p, 'lampsPlaced')) return
  mkSetFlag(p, 'lampsPlaced')""")

rep(u"function mkPlaceEndings(p) {",
    u"""function mkPlaceEndings(p) {
  if (mkFlag(p, 'endingsPlaced')) return
  mkSetFlag(p, 'endingsPlaced')""")

rep(u"  mkLater(p.server, 60, function () {\n    mkSpawnNpcs(p)\n    mkStartChapter(p)\n  })",
    u"""  mkLater(p.server, 60, function () {
    if (!mkFlag(p, 'npcPlaced')) { mkSetFlag(p, 'npcPlaced'); mkSpawnNpcs(p) }
    mkStartChapter(p)
  })""")

# ---------------------------------------------------------------- 6) 魔女：单只 + 血量随人数
rep(u"function mkSpawnWitch(p) {\n  var level = p.level",
    u"""function mkSpawnWitch(p) {
  if (mkHasWitch(p)) return
  var level = p.level""")
rep(u"      e.getAttribute(MKAttr.MAX_HEALTH).setBaseValue(900.0)\n      e.setHealth(900)",
    u"""      var n = mkMembers(p).length
      var hp = 900.0 * (n >= 3 ? 2.5 : (n === 2 ? 1.8 : 1.0))
      e.getAttribute(MKAttr.MAX_HEALTH).setBaseValue(hp)
      e.setHealth(hp)""")
rep(u"    p.server.runCommandSilent('bossbar set mkstory:witch max 900')\n    p.server.runCommandSilent('bossbar set mkstory:witch value 900')\n    p.server.runCommandSilent('bossbar set mkstory:witch players ' + p.username)",
    u"""    var bossHp = Math.round(900 * (mkMembers(p).length >= 3 ? 2.5 : (mkMembers(p).length === 2 ? 1.8 : 1.0)))
    p.server.runCommandSilent('bossbar set mkstory:witch max ' + bossHp)
    p.server.runCommandSilent('bossbar set mkstory:witch value ' + bossHp)
    var names = []
    var mm = mkMembers(p)
    for (var mi = 0; mi < mm.length; mi++) names.push(mm[mi].username)
    p.server.runCommandSilent('bossbar set mkstory:witch players ' + names.join(' '))""")

# ---------------------------------------------------------------- 7) 奖励全队都有
rep(u"    p.give(Item.of('minecraft:compass'))\n    p.server.runCommandSilent('xp add ' + p.username + ' 300 points')",
    u"    mkGiveAll(p, Item.of('minecraft:compass'))\n    mkXpAll(p, 300)")
rep(u"    p.server.runCommandSilent('xp add ' + p.username + ' 500 points')",
    u"    mkXpAll(p, 500)")
rep(u"    p.give(Item.of('minecraft:nether_star'))",
    u"    mkGiveAll(p, Item.of('minecraft:nether_star'))")

# ---------------------------------------------------------------- 8) 登录接进度
rep(u"    mkAutoStart(p)",
    u"""    if (!mkCoopJoin(p)) mkAutoStart(p)""")

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('patched story.js: %d -> %d bytes, 新增队伍逻辑' % (orig_len, len(src)))
