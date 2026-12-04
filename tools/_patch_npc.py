# -*- coding: utf-8 -*-
"""防止剧情 NPC 重复生成：改为「查重 → 缺谁补谁 → 太远就挪过来」，并清掉多余的。"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()


def rep(old, new):
    global src
    assert old in src, 'ANCHOR MISS: ' + old[:60]
    src = src.replace(old, new, 1)


# 1) 找出场上所有剧情 NPC
rep(u'function mkNearestNpc(p, r) {', u'''function mkAllNpcs(level) {
  var out = []
  try {
    var all = level.getAllEntities()
    for (var i = 0; i < all.length; i++) {
      try { if (all[i].tags && all[i].tags.contains('mk_story_npc')) out.push(all[i]) } catch (e) { }
    }
  } catch (err) { }
  return out
}

// 保证场上「每个名字只有一个」：缺的补、太远的挪过来、多出来的删掉
function mkEnsureNpcs(p) {
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  var slots = [
    { plain: '米拉', name: '§d米拉', model: 'geckolib:winefox_saint', dx: 2, dz: 0, kind: 'maid' },
    { plain: '珍妮', name: '§b珍妮', model: 'geckolib:sta', dx: -2, dz: 0, kind: 'maid' },
    { plain: '凛', name: '§a凛', model: 'geckolib:zhiban_new_year', dx: 0, dz: 2, kind: 'maid' },
    { plain: '老陶', name: '§6老陶', model: null, dx: 3, dz: 2, kind: 'villager' }
  ]
  var list = mkAllNpcs(p.level)
  var best = {}
  var removed = 0
  for (var i = 0; i < list.length; i++) {
    var nm = ''
    try { nm = String(list[i].getName().getString()).replace(/§./g, '') } catch (e) { }
    var d = 1e9
    try { d = p.distanceToEntity(list[i]) } catch (e2) { }
    if (!best[nm]) { best[nm] = { e: list[i], d: d }; continue }
    if (d < best[nm].d) {
      try { best[nm].e.discard(); removed++ } catch (e3) { }
      best[nm] = { e: list[i], d: d }
    } else {
      try { list[i].discard(); removed++ } catch (e4) { }
    }
  }
  var made = 0, moved = 0
  for (var s = 0; s < slots.length; s++) {
    var sl = slots[s]
    var tx = x + sl.dx, ty = y + 1, tz = z + sl.dz
    var hit = best[sl.plain]
    if (hit) {
      if (hit.d > 24) { try { hit.e.teleportTo(tx, ty, tz); moved++ } catch (e5) { } }
      continue
    }
    try {
      if (sl.kind === 'maid') {
        var m = p.level.createEntity('touhou_little_maid:maid')
        m.setPos(tx, ty, tz)
        m.setCustomName(MKComp.literal(sl.name))
        m.setCustomNameVisible(true)
        m.tags.add('mk_story_npc')
        try { m.setModelId(sl.model) } catch (er) { }
        m.setPersistenceRequired()
        p.level.addFreshEntity(m)
      } else {
        p.server.runCommandSilent('execute in ' + dim + ' run summon minecraft:villager ' + tx + ' ' + ty + ' ' + tz +
          ' {Tags:["mk_story_npc"],PersistenceRequired:1b,CustomName:\\'{"text":"老陶","color":"gold"}\\',CustomNameVisible:1b,Profession:"minecraft:farmer",VillagerData:{profession:"minecraft:farmer",type:"minecraft:plains",level:3}}')
      }
      made++
    } catch (err) { p.tell('§c摆 NPC 失败：' + err) }
  }
  if (removed > 0) console.info('[MKSTORY] 清掉重复 NPC：' + removed)
  if (made > 0) mkSay(p, '§7米拉、珍妮、凛站在你面前。老陶在旁边数着什么。')
  else if (moved > 0) mkSay(p, '§7（他们从营地那头走了过来。）')
  else if (removed > 0) p.tell('§7（清掉了多余的 ' + removed + ' 个身影。）')
  return made + moved
}

function mkNearestNpc(p, r) {''')

# 2) 旧 mkSpawnNpcs 改成「幂等」包装
old_spawn_start = u"function mkSpawnNpcs(p) {\n  var dim = String(p.level.dimension)\n  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)"
i = src.index(old_spawn_start)
j = src.index(u"\nfunction mkNearestNpc", i) if u"\nfunction mkNearestNpc" in src[i:] else -1
# 旧函数体到下一个 "function " 开头
rest = src[i:]
nxt = rest.find(u'\nfunction ', 1)
old_block = rest[:nxt]
src = src[:i] + u"function mkSpawnNpcs(p) {\n  return mkEnsureNpcs(p)\n}\n" + src[i + nxt:]

# 3) mkPointAt：不再用「一次性补摆」，每次都查重
rep(u"""  if (s.type === 'talk' && !mkNearestNpc(p, 96) && !mkFlag(p, 'npcRespawn')) {
    mkSetFlag(p, 'npcRespawn')
    try { mkSpawnNpcs(p) } catch (e3) { }
  }""",
    u"""  if (s.type === 'talk' && !mkNearestNpc(p, 96)) {
    try { mkEnsureNpcs(p) } catch (e3) { }
  }""")

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('patched ensure-npcs')
