# -*- coding: utf-8 -*-
"""NPC 彻底去重：每次「摆人」先 /kill 掉所有 mk_story_npc，再按 4 个位置重摆。
   找不人时不再叠加，而是先清空再重摆（必然只有一套）。"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()

# 1) mkSpawnNpcs：先清场再摆
old_wrap = u"function mkSpawnNpcs(p) {\n  return mkEnsureNpcs(p)\n}"
assert old_wrap in src
spawn_impl = u'''function mkNpcClear(p) {
  var dim = String(p.level.dimension)
  try { p.server.runCommandSilent('execute in ' + dim + ' run kill @e[type=!minecraft:player,tag=mk_story_npc]') } catch (e) { console.error('[MKSTORY] clear npc: ' + e) }
}

function mkSpawnNpcs(p) {
  // 先把旧的（包括历史上重复出来的）全清掉，保证永远只有一套
  mkNpcClear(p)
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  var slots = [
    { key: 'mila', name: '§d米拉', model: 'geckolib:winefox_saint', dx: 2, dz: 0, kind: 'maid' },
    { key: 'jenny', name: '§b珍妮', model: 'geckolib:sta', dx: -2, dz: 0, kind: 'maid' },
    { key: 'rin', name: '§a凛', model: 'geckolib:zhiban_new_year', dx: 0, dz: 2, kind: 'maid' },
    { key: 'taotao', name: '§6老陶', model: null, dx: 3, dz: 2, kind: 'villager' }
  ]
  var made = 0
  for (var i = 0; i < slots.length; i++) {
    var sl = slots[i]
    var tx = x + sl.dx, ty = y + 1, tz = z + sl.dz
    try {
      if (sl.kind === 'maid') {
        var m = p.level.createEntity('touhou_little_maid:maid')
        m.setPos(tx, ty, tz)
        try { m.setCustomName(MKComp.literal(sl.name)); m.setCustomNameVisible(true) } catch (en) { }
        m.tags.add('mk_story_npc')
        m.tags.add('mk_npc_' + sl.key)
        try { m.setModelId(sl.model) } catch (er) { }
        m.setPersistenceRequired()
        p.level.addFreshEntity(m)
      } else {
        p.server.runCommandSilent('execute in ' + dim + ' run summon minecraft:villager ' + tx + ' ' + ty + ' ' + tz +
          ' {Tags:["mk_story_npc","mk_npc_' + sl.key + '"],PersistenceRequired:1b,CustomName:\\'{"text":"老陶","color":"gold"}\\',CustomNameVisible:1b,Profession:"minecraft:farmer",VillagerData:{profession:"minecraft:farmer",type:"minecraft:plains",level:3}}')
      }
      made++
    } catch (err) { p.tell('§c摆 NPC 失败：' + err) }
  }
  if (made > 0) mkSay(p, '§7米拉、珍妮、凛站在你面前。老陶在旁边数着什么。')
  return made
}
'''
src = src.replace(old_wrap, spawn_impl, 1)

# 2) mkEnsureNpcs：只在「附近真的没有人」时清场重摆，并带 30 秒冷却
start = src.index(u'function mkEnsureNpcs(p) {')
end = src.index(u'\nfunction mkNearestNpc(p, r) {', start)
guard = u'''function mkEnsureNpcs(p) {
  if (mkNearestNpc(p, 96)) return 0
  var now = 0
  try { now = p.server.tickCount } catch (et) { }
  var last = 0
  try { last = mkD(p).getLong('mkNpcFixAt') } catch (el) { }
  if (last > 0 && now - last < 600) return 0
  try { mkWriteAll(p, 'mkNpcFixAt', 'long', now) } catch (ew) { }
  p.tell('§7（附近找不到人，把队伍叫过来了。）')
  return mkSpawnNpcs(p)
}
'''
src = src[:start] + guard + src[end:]

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('hard-reset npc spawn ok')
