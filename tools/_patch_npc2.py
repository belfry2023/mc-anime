# -*- coding: utf-8 -*-
"""NPC 查重改用「专属 tag」而不是显示名，避免名字取不到时误删。"""
import io
import re

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()

start = src.index(u'function mkEnsureNpcs(p) {')
end = src.index(u'\nfunction mkNearestNpc(p, r) {', start)
new_fn = u'''function mkEnsureNpcs(p) {
  var dim = String(p.level.dimension)
  var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
  var slots = [
    { key: 'mila', plain: '米拉', name: '§d米拉', model: 'geckolib:winefox_saint', dx: 2, dz: 0, kind: 'maid' },
    { key: 'jenny', plain: '珍妮', name: '§b珍妮', model: 'geckolib:sta', dx: -2, dz: 0, kind: 'maid' },
    { key: 'rin', plain: '凛', name: '§a凛', model: 'geckolib:zhiban_new_year', dx: 0, dz: 2, kind: 'maid' },
    { key: 'taotao', plain: '老陶', name: '§6老陶', model: null, dx: 3, dz: 2, kind: 'villager' }
  ]
  var list = mkAllNpcs(p.level)
  var best = {}
  var removed = 0
  for (var i = 0; i < list.length; i++) {
    var e = list[i]
    var key = null
    // 1) 优先看专属 tag（最稳，不受显示名影响）
    for (var s0 = 0; s0 < slots.length; s0++) {
      try { if (e.tags && e.tags.contains('mk_npc_' + slots[s0].key)) { key = slots[s0].key; break } } catch (e0) { }
    }
    // 2) 老版本 NPC 没有专属 tag，退回按显示名认
    if (!key) {
      var nm = ''
      try { nm = String(e.getName().getString()).replace(/§./g, '') } catch (e1) { }
      for (var s1 = 0; s1 < slots.length; s1++) { if (nm && nm.indexOf(slots[s1].plain) >= 0) { key = slots[s1].key; break } }
    }
    if (!key) continue   // 认不出来的不碰，绝不误删
    var d = 1e9
    try { d = p.distanceToEntity(e) } catch (e2) { }
    if (!best[key]) { best[key] = { e: e, d: d }; continue }
    if (d < best[key].d) {
      try { best[key].e.discard(); removed++ } catch (e3) { }
      best[key] = { e: e, d: d }
    } else {
      try { e.discard(); removed++ } catch (e4) { }
    }
  }
  var made = 0, moved = 0
  for (var s = 0; s < slots.length; s++) {
    var sl = slots[s]
    var tx = x + sl.dx, ty = y + 1, tz = z + sl.dz
    var hit = best[sl.key]
    if (hit) {
      if (hit.d > 24) { try { hit.e.teleportTo(tx, ty, tz); moved++ } catch (e5) { } }
      continue
    }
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
  if (removed > 0) console.info('[MKSTORY] 清掉重复 NPC：' + removed)
  if (made > 0) mkSay(p, '§7米拉、珍妮、凛站在你面前。老陶在旁边数着什么。')
  else if (moved > 0) mkSay(p, '§7（他们从营地那头走了过来。）')
  else if (removed > 0) p.tell('§7（清掉了多余的 ' + removed + ' 个身影。）')
  return made + moved
}
'''
src = src[:start] + new_fn + src[end:]
io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('tag-based dedupe ok')
