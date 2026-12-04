# -*- coding: utf-8 -*-
"""魔女 AI 自愈 + 调试命令：热重载后 MK_WITCH.phase 归零导致 AI 不跑；修正并加 /mkwitchai。"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()


def rep(old, new):
    global src
    assert old in src, 'MISS: ' + old[:60]
    src = src.replace(old, new, 1)


# 1) isAlive() 可能抛异常 → 用 health 判定
rep(u'''    if (!witch || !witch.isAlive()) return''',
    u'''    if (!witch) return
    try { if (witch.health <= 0) return } catch (eh) { return }''')

# 2) phase 自愈：即使脚本重载丢了状态，只要场上有魔女就重新接管
rep(u'''  if (!MK_WITCH.phase || MK_WITCH.phase === 0) return''',
    u'''  MK_WITCH.scan = (MK_WITCH.scan || 0) + 1
  if (!MK_WITCH.phase || MK_WITCH.phase === 0) {
    // 热重载后 phase 会归零；每 10 tick 找一次场上的魔女，找到就直接接管
    if (MK_WITCH.scan % 10 !== 0) return
  }''')

rep(u'''  if (!witch) { MK_WITCH.phase = 0; return }''',
    u'''  if (!witch) { MK_WITCH.phase = 0; return }
  if (MK_WITCH.phase === 0) {
    MK_WITCH.phase = 1
    MK_WITCH.nameTimer = 0
    console.info('[MKSTORY] 重新接管场上的星之魔女 AI')
  }''')

# 3) 调试命令 /mkwitchai：打印状态并强制跑一次
dbg = u'''
simple('mkwitchai', function (p) {
  var players = p.server.players
  var witch = null
  var near = p.level.getEntitiesWithin(p.boundingBox.inflate(128))
  for (var i = 0; i < near.length; i++) {
    try { if (near[i].tags && near[i].tags.contains('mk_witch')) { witch = near[i]; break } } catch (e) { }
  }
  if (!witch) { p.tell('§c附近 128 格内没有找到星之魔女（mk_witch）'); return }
  var d = -1
  try { d = p.distanceToEntity(witch) } catch (e2) { }
  var navOk = 'n/a'
  try { navOk = String(!!witch.getNavigation()) } catch (e3) { navOk = 'ERR ' + e3 }
  p.tell('§b[魔女诊断]§7 找到实体；距离 ' + Math.round(d) + ' 格；phase=' + MK_WITCH.phase +
    '；血量 ' + Math.round(witch.health) + '；导航=' + navOk)
  MK_WITCH.phase = 1
  mkWitchAI(witch)
  p.tell('§7已强制跑一次 AI；若她仍不动，把上面这行发给我。')
})

'''
rep(u"simple('mknpc', function (p) {", dbg + u"simple('mknpc', function (p) {")

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('witch ai self-heal + debug ok')
