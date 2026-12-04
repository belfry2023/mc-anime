# -*- coding: utf-8 -*-
"""星之魔女会主动打人：脚本驱动追击 + 近战 + 远程咒弹（TLM 女仆本身没有攻击 AI）。"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()

ai = u'''
// ---------------- 星之魔女 AI（TLM 女仆没有战斗脑，脚本驱动） ----------------
function mkWitchAI(witch) {
  try {
    if (!witch || !witch.isAlive()) return
    var players = witch.level.getServer().players
    var best = null, bd = 64
    for (var i = 0; i < players.length; i++) {
      try {
        var d0 = witch.distanceToEntity(players[i])
        if (d0 < bd) { bd = d0; best = players[i] }
      } catch (e) { }
    }
    if (!best) return
    try { witch.getLookControl().setLookAt(best, 40, 40) } catch (e1) { }
    if (bd > 2.6) {
      try { witch.getNavigation().moveTo(best, 1.2) } catch (e2) { }
      try {
        var mv = witch.getDeltaMovement()
        if (witch.horizontalCollision && witch.onGround) witch.setDeltaMovement(mv.x, 0.42, mv.z)
      } catch (e3) { }
    } else {
      try { witch.getNavigation().stop() } catch (e4) { }
      MK_WITCH.melee = (MK_WITCH.melee || 0) + 1
      if (MK_WITCH.melee % 20 === 0) {
        var dmg = (MK_WITCH.phase >= 3) ? 12 : 8
        try { best.hurt(witch.level.damageSources().mobAttack(witch), dmg) } catch (e5) { }
        try { witch.swing('main_hand') } catch (e6) { }
        try { witch.level.getServer().runCommandSilent('execute at @e[tag=mk_witch,limit=1] run playsound minecraft:entity.player.attack.sweep player @a[distance=..40] ~ ~ ~ 0.9 0.8') } catch (e7) { }
      }
    }
    MK_WITCH.ranged = (MK_WITCH.ranged || 0) + 1
    if (bd > 3.5 && bd < 28 && MK_WITCH.ranged % 60 === 0) {
      var dmg2 = (MK_WITCH.phase >= 3) ? 10 : 6
      try { best.hurt(witch.level.damageSources().mobAttack(witch), dmg2) } catch (e8) { }
      try {
        var srv = witch.level.getServer()
        srv.runCommandSilent('particle minecraft:soul_fire_flame ' + Math.floor(best.x) + ' ' + Math.floor(best.y + 1) + ' ' + Math.floor(best.z) + ' 0.3 0.4 0.3 0.02 24 normal')
        srv.runCommandSilent('execute at @e[tag=mk_witch,limit=1] run playsound minecraft:entity.blaze.shoot player @a[distance=..40] ~ ~ ~ 1 0.9')
      } catch (e9) { }
    }
  } catch (err) { }
}

function mkWitchTick(server) {'''

assert u'function mkWitchTick(server) {' in src
src = src.replace(u'function mkWitchTick(server) {', ai, 1)

old = u'''  if (!witch) { MK_WITCH.phase = 0; return }'''
new = u'''  if (!witch) { MK_WITCH.phase = 0; return }

  mkWitchAI(witch)'''
assert old in src
src = src.replace(old, new, 1)

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('witch ai patched')
