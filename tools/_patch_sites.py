# -*- coding: utf-8 -*-
"""剧情地点改造：
1) NPC 不再出现在脚边 —— 改到最近的村庄（没有村庄就在 64 格外扎营）
2) 钟楼建在村子（或营地）外侧 48 格，Boss 在钟楼下出场
3) 给「潮汐罗盘」（指南针），右键显示下一站的方向与距离
"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()


def rep(old, new, cnt=1):
    global src
    assert old in src, 'ANCHOR MISS: ' + old[:70]
    src = src.replace(old, new, cnt)


SITE = u'''// ---------------- 剧情地点（村庄 / 营地 / 钟楼） ----------------
var MKTagKey = Java.loadClass('net.minecraft.tags.TagKey')
var MKRegistries = Java.loadClass('net.minecraft.core.registries.Registries')
var MKRL = Java.loadClass('net.minecraft.resources.ResourceLocation')
var MKBlockPos = Java.loadClass('net.minecraft.core.BlockPos')

function mkPosOf(p, key) {
  try {
    var s = String(mkD(p).getString('mkPos_' + key))
    if (s && s.length > 2 && s !== 'null') {
      var a = s.split(',')
      return { x: parseInt(a[0], 10), y: parseInt(a[1], 10), z: parseInt(a[2], 10) }
    }
  } catch (e) { }
  return null
}

function mkLocate(p, structureId) {
  try {
    var key = MKTagKey.create(MKRegistries.STRUCTURE, new MKRL(structureId))
    var ox = Math.floor(p.x), oy = Math.floor(p.y), oz = Math.floor(p.z)
    var origin = new MKBlockPos(ox, oy, oz)
    var found = p.level.findNearestMapStructure(key, origin, 60, false)
    if (!found) return null
    var bp = found.getFirst()
    var dx = bp.getX() - ox, dz = bp.getZ() - oz
    return { x: bp.getX(), y: bp.getY() + 1, z: bp.getZ(), d: Math.round(Math.sqrt(dx * dx + dz * dz)) }
  } catch (e) { return null }
}

function mkFindVillage(p) {
  // 1) 192 格内已经有村民 → 就是它
  try {
    var best = null, bd = 1e9
    var list = p.level.getEntitiesWithin(p.boundingBox.inflate(192))
    for (var i = 0; i < list.length; i++) {
      try {
        if (list[i].type !== 'minecraft:villager') continue
        var dd = p.distanceToEntity(list[i])
        if (dd < bd) { bd = dd; best = list[i] }
      } catch (e) { }
    }
    if (best) return { x: Math.floor(best.x), y: Math.floor(best.y) + 1, z: Math.floor(best.z), d: Math.round(bd), real: true }
  } catch (e2) { }
  // 2) 结构定位
  var ids = ['minecraft:village_plains', 'minecraft:village_taiga', 'minecraft:village_snowy', 'minecraft:village_desert', 'minecraft:village_savanna']
  var near = null
  for (var k = 0; k < ids.length; k++) {
    var v = mkLocate(p, ids[k])
    if (v && (!near || v.d < near.d)) near = v
  }
  if (near) { near.real = true; return near }
  return null
}

// 附近没有村子 → 64 格外扎个小营地（石台 + 木柱 + 屋顶 + 灯笼）
function mkBuildCamp(p) {
  var dim = String(p.level.dimension)
  var cx = Math.floor(p.x) + 64
  var cz = Math.floor(p.z)
  var cy = Math.floor(p.y)
  try {
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy - 1) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + cy + ' ' + (cz + 5) + ' minecraft:cobblestone')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy + 1) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + (cy + 4) + ' ' + (cz + 5) + ' minecraft:oak_planks hollow')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 4) + ' ' + (cy + 1) + ' ' + (cz - 4) + ' ' + (cx + 4) + ' ' + (cy + 4) + ' ' + (cz + 4) + ' minecraft:air')
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx - 5) + ' ' + (cy + 4) + ' ' + (cz - 5) + ' ' + (cx + 5) + ' ' + (cy + 4) + ' ' + (cz + 5) + ' minecraft:dark_oak_planks')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx - 6) + ' ' + (cy + 2) + ' ' + (cz - 6) + ' minecraft:lantern[hanging=true]')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx + 6) + ' ' + (cy + 2) + ' ' + (cz + 6) + ' minecraft:lantern[hanging=true]')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + cx + ' ' + (cy + 1) + ' ' + cz + ' minecraft:campfire')
  } catch (e) { console.error('[MKSTORY] camp: ' + e) }
  return { x: cx, y: cy + 1, z: cz, d: 64, real: false }
}

// 地点只算一次，之后从 persistentData 读
function mkSiteInit(p) {
  var v = mkPosOf(p, 'village')
  if (v) return v
  var found = mkFindVillage(p)
  if (!found) found = mkBuildCamp(p)
  mkSetPos(p, 'village', found.x, found.y, found.z)
  try { if (!mkHasItem(p, 'minecraft:compass')) mkGiveAll(p, Item.of('minecraft:compass')) } catch (eg) { }
  if (found.real) mkSay(p, '§7（老陶他们就在村子里的空地上——' + found.d + ' 格 · ' + mkDir(p, found.x, found.z) + '。§f右键潮汐罗盘§7 随时问路。）')
  else mkSay(p, '§7（附近没有村子，老陶在 ' + found.d + ' 格外的营地扎了营。§f右键潮汐罗盘§7 问路。）')
  return found
}

function mkCompassUse(p) {
  var st = mkCurStep(p)
  var t = null, nm = ''
  if (!st) { t = mkPosOf(p, 'belfry'); nm = '钟楼' }
  else if (st.type === 'talk' || st.type === 'ledger') { t = mkPosOf(p, 'village'); nm = '村子（老陶他们）' }
  else if (st.type === 'light') {
    var l = mkNearestUnlitLamp(p)
    if (l) { t = { x: l.x, y: l.y, z: l.z }; nm = '还没亮的灯' } else { t = mkPosOf(p, 'village'); nm = '村子' }
  } else if (st.type === 'boss') { t = mkPosOf(p, 'belfry'); nm = '钟楼' }
  else if (st.type === 'ending') {
    var en = mkNearestEndingPos(p)
    if (en) { t = { x: en.x, y: en.y, z: en.z }; nm = '碑' }
  }
  if (!t) { p.tell('§7潮汐罗盘一动不动。'); return }
  var r = mkRangeTo(p, t.x, t.y, t.z)
  p.tell('§b潮汐罗盘§7：§f' + nm + '§7 在 §f' + r + ' 格§7 · §f' + mkDir(p, t.x, t.z) + '§7（X ' + t.x + ' Y ' + t.y + ' Z ' + t.z + '）')
  try { p.server.runCommandSilent('playsound minecraft:block.note_block.chime player ' + p.username + ' ~ ~ ~ 1 1.6') } catch (e) { }
  try { p.server.runCommandSilent('particle minecraft:end_rod ' + Math.floor(p.x) + ' ' + (Math.floor(p.y) + 1.2) + ' ' + Math.floor(p.z) + ' 0.25 0.25 0.25 0.01 10 normal') } catch (e2) { }
}

ItemEvents.rightClicked('minecraft:compass', function (event) {
  try {
    var p = null
    try { p = event.player } catch (e1) { }
    if (!p) { try { p = event.getPlayer() } catch (e2) { } }
    if (p) mkCompassUse(p)
  } catch (err) { console.error('[MKSTORY] compass: ' + err) }
})

'''

# 1) 在 mkNpcClear 之前插入地点相关函数 + 罗盘事件
rep(u'function mkNpcClear(p) {', SITE + u'function mkNpcClear(p) {')

# 2) mkSpawnNpcs：改到村子摆人
rep(u"""function mkSpawnNpcs(p) {
  // 先把旧的（包括历史上重复出来的）全清掉，保证永远只有一套
  mkNpcClear(p)
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)""",
    u"""function mkSpawnNpcs(p) {
  // 先把旧的（包括历史上重复出来的）全清掉，保证永远只有一套
  mkNpcClear(p)
  var dim = String(p.level.dimension)
  var site = mkSiteInit(p)
  var x = site.x, y = site.y, z = site.z""")

rep(u"  if (made > 0) mkSay(p, '§7米拉、珍妮、凛站在你面前。老陶在旁边数着什么。')",
    u"  if (made > 0) mkSay(p, '§7村子里的空地上，米拉、珍妮、凛站在那里。老陶在旁边数着什么。')")

# 3) 找不到人时：提示在村里，而不是把人叫到脚边
rep(u"""function mkEnsureNpcs(p) {
  if (mkNearestNpc(p, 96)) return 0""",
    u"""function mkEnsureNpcs(p) {
  if (mkNearestNpc(p, 160)) return 0""")

rep(u"""  p.tell('§7（附近找不到人，把队伍叫过来了。）')
  return mkSpawnNpcs(p)""",
    u"""  p.tell('§7（他们还在村子里，没跟过来——§f右键潮汐罗盘§7 问方向。）')
  return 0""")

# 4) 钟楼：建在村子外侧 48 格，并记录坐标
rep(u"""function mkPlaceBelfry(p) {
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x) + 9
  var y = Math.floor(p.y)
  var z = Math.floor(p.z) + 9""",
    u"""function mkPlaceBelfry(p) {
  var dim = String(p.level.dimension)
  var old = mkPosOf(p, 'belfry')
  if (old) return old
  var site = mkSiteInit(p)
  var x = site.x + 48
  var y = site.y - 1
  var z = site.z""")

rep(u"""  } catch (err) { console.error('[MKSTORY] belfry: ' + err) }
  return { x: x, y: y, z: z }
}""",
    u"""  } catch (err) { console.error('[MKSTORY] belfry: ' + err) }
  mkSetPos(p, 'belfry', x, y + 1, z)
  mkSay(p, '§7钟楼在村子外侧 ' + mkRangeTo(p, x, y, z) + ' 格 · ' + mkDir(p, x, z) + '。§f右键潮汐罗盘§7 带路。')
  return { x: x, y: y + 1, z: z }
}""")

# 5) 开场时先定地点、给罗盘
rep(u"""    if (!p) return
    // 每次进世界先清掉所有剧情 NPC，再按当前位置重摆一套（保证永远只有一套）
    try { mkSpawnNpcs(p) } catch (en) { console.error('[MKSTORY] login npc: ' + en) }""",
    u"""    if (!p) return
    // 每次进世界先把队伍放回村子，保证永远只有一套（并且不在玩家脚边）
    try { mkSiteInit(p) } catch (es0) { }
    try { mkSpawnNpcs(p) } catch (en) { console.error('[MKSTORY] login npc: ' + en) }""")

# 6) 整段重写 mkTargetHint（index 定位，避免锚点漂移）
start = src.index(u'function mkTargetHint(p, s) {')
end = src.index(u'\nfunction ', start + 10)
hint = u'''function mkTargetHint(p, s) {
  if (!s) return ''
  try {
    if (s.type === 'talk') {
      var npc = mkNearestNpc(p, 128)
      if (!npc) {
        var vs = mkPosOf(p, 'village')
        if (vs) return '\u00a77' + '\uff08\u8001\u9676\u4ed6\u4eec\u8fd8\u5728\u6751\u5b50\u91cc \u00b7 ' + mkRangeTo(p, vs.x, vs.y, vs.z) + ' \u683c \u00b7 ' + mkDir(p, vs.x, vs.z) + '\uff0c\u53f3\u952e\u6f6e\u6c50\u7f57\u76d8\u95ee\u8def\uff09'
        return '\u00a77' + '\uff08\u8ddf\u7740\u6f6e\u6c50\u7f57\u76d8\u8d70\uff09'
      }
      var nm = 'NPC'
      try { nm = String(npc.getName().getString()) } catch (e) { }
      return '\u00a77' + '\uff08' + nm + ' \u5728 ' + mkRangeTo(p, npc.x, npc.y, npc.z) + ' \u683c \u00b7 ' + mkDir(p, npc.x, npc.z) + '\uff09'
    }
    if (s.type === 'light') {
      var lamp = mkNearestUnlitLamp(p)
      if (!lamp) return '\u00a77' + '\uff08\u706f\u90fd\u4eae\u4e86\uff09'
      return '\u00a77' + '\uff08\u6ca1\u4eae\u7684\u706f\u8fd8\u5dee ' + (s.n - mkNum(p, 'lamps')) + ' \u76cf \u00b7 \u6700\u8fd1\u4e00\u76cf ' + lamp.r + ' \u683c \u00b7 ' + mkDir(p, lamp.x, lamp.z) + '\uff09'
    }
    if (s.type === 'ledger') return '\u00a77' + '\uff08\u4e3b\u624b\u62ff\u540d\u5b57\u7c3f\uff1a\u53f3\u952e=\u5408\u4e0a\uff1b\u6f5c\u884c+\u53f3\u952e=\u5212\u540d\uff09'
    if (s.type === 'ending') {
      var end = mkNearestEndingPos(p)
      if (!end) return '\u00a77'
      return '\u00a77' + '\uff08\u6700\u8fd1\u7684\u7891 ' + end.r + ' \u683c \u00b7 ' + mkDir(p, end.x, end.z) + '\uff0c\u8d70\u8fc7\u53bb\u6309 ; \uff09'
    }
    if (s.type === 'boss') {
      var bf = mkPosOf(p, 'belfry')
      if (bf) return '\u00a77' + '\uff08\u949f\u697c \u00b7 ' + mkRangeTo(p, bf.x, bf.y, bf.z) + ' \u683c \u00b7 ' + mkDir(p, bf.x, bf.z) + '\uff0c\u8d70\u8fc7\u53bb\u5979\u5c31\u4f1a\u51fa\u6765\uff09'
      return '\u00a77' + '\uff08\u5979\u7684\u8840\u6761\u5728\u4e0a\u65b9\uff09'
    }
  } catch (err) { }
  return ''
}
'''
src = src[:start] + hint + src[end:]

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('sites + compass patched (index-based hint)')
