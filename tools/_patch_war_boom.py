import io, sys

BASE = 'game/.minecraft/kubejs/server_scripts/'

# ---------------- mkw.js ----------------
p = BASE + 'mkw.js'
s = io.open(p, encoding='utf-8').read()

helpers = '''
// ===== 地形破坏（战争模块专用）=====
// 用程序化爆炸（ExplosionInteraction.TNT）直接改方块，不受 mobGriefing 影响
var MKW_Level = Java.loadClass('net.minecraft.world.level.Level')
var MKW_AABB = Java.loadClass('net.minecraft.world.phys.AABB')

function warBlast(x, y, z, power, fire) {
  var level = war.level
  if (!level) return false
  try {
    level.explode(null, x, y, z, power, !!fire, MKW_Level.ExplosionInteraction.TNT)
    return true
  } catch (errB1) {
    console.error('[MKWAR] explode(TNT) failed: ' + errB1)
  }
  try {
    level.explode(null, x, y, z, power, !!fire, MKW_Level.ExplosionInteraction.BLOCK)
    return true
  } catch (errB2) {}
  try {
    level.explode(null, x, y, z, power, !!fire)
    return true
  } catch (errB3) {}
  try {
    level.runCommandSilent('summon minecraft:tnt ' + Math.round(x) + ' ' + Math.round(y) + ' ' + Math.round(z) + ' {fuse:0s}')
    return true
  } catch (errB4) {}
  return false
}

function warBox(r) {
  var level = war.level
  if (!level) return []
  try {
    return level.getEntitiesWithin(new MKW_AABB(war.cx - r, war.cy - 12, war.cz - r, war.cx + r, war.cy + 24, war.cz + r))
  } catch (errBox) {}
  return []
}

function warTagged(list, tag) {
  var out = []
  for (var i = 0; i < list.length; i++) {
    try {
      if (list[i].tags && list[i].tags.contains(tag)) out.push(list[i])
    } catch (errT) {}
  }
  return out
}

function warFx(x, y, z, sound, particle) {
  var level = war.level
  if (!level) return
  try {
    level.runCommandSilent('playsound ' + sound + ' master @a ' + Math.round(x) + ' ' + Math.round(y) + ' ' + Math.round(z) + ' 2.5 1')
  } catch (e1) {}
  try {
    level.runCommandSilent('particle ' + particle + ' ' + x + ' ' + y + ' ' + z + ' 1.2 0.6 1.2 0.02 30 force')
  } catch (e2) {}
}

// 守军炮兵：每 5 秒向远处敌群打 2 发，避开自家守军
function warBattery() {
  var box = warBox(38)
  var reds = warTagged(box, 'mk_red')
  if (!reds.length) return 0
  var blues = warTagged(box, 'mk_blue')
  var shots = 0
  for (var i = 0; i < reds.length && shots < 2; i++) {
    var r = reds[i]
    var safe = true
    for (var k = 0; k < blues.length; k++) {
      try {
        if (blues[k].distanceToEntitySqr(r) < 30) {
          safe = false
          break
        }
      } catch (eS) {}
    }
    if (!safe) continue
    if (warBlast(r.x, r.y + 0.4, r.z, 2.4, false)) {
      warFx(r.x, r.y, r.z, 'minecraft:entity.generic.explode', 'minecraft:explosion')
      shots++
    }
  }
  return shots
}

// 敌军工兵：贴近要塞就自爆（真的炸墙）
function warSappers() {
  var box = warBox(16)
  var reds = warTagged(box, 'mk_red')
  var max = Math.min(2, reds.length)
  var done = 0
  for (var i = 0; i < max; i++) {
    var r = reds[i]
    var x = r.x,
      y = r.y,
      z = r.z
    if (warBlast(x, y + 0.4, z, 3.4, true)) {
      warFx(x, y, z, 'minecraft:entity.generic.explode', 'minecraft:explosion_emitter')
      try {
        r.discard()
      } catch (eD) {
        try {
          r.kill()
        } catch (eK) {}
      }
      done++
    }
  }
  return done
}
'''

anchor = "function warBarSetup(server) {"
if anchor not in s:
    print('MISS: warBarSetup anchor')
    sys.exit(1)
s = s.replace(anchor, helpers + '\n' + anchor, 1)

# warStart: remember level + fort centre
old_start = """  if (!war.cx && !war.cz) { war.cx = Math.floor(p.x); war.cy = Math.floor(p.y); war.cz = Math.floor(p.z) }"""
new_start = """  if (!war.cx && !war.cz) { war.cx = Math.floor(p.x); war.cy = Math.floor(p.y); war.cz = Math.floor(p.z) }
  war.level = p.level"""
if old_start not in s:
    print('MISS: warStart centre line')
    sys.exit(2)
s = s.replace(old_start, new_start, 1)

# tick: add artillery + sappers
old_tick = """  var red = warBarUpdate(server)
  var blue = warCount(server, 'mk_blue')"""
new_tick = """  var red = warBarUpdate(server)
  var blue = warCount(server, 'mk_blue')

  // 地形破坏：守军炮兵 / 敌军工兵（每 5 秒 / 每 7 秒）
  if (server.tickCount % 100 === 0) {
    try {
      warBattery()
    } catch (errBat) {
      console.error('[MKWAR] battery error: ' + errBat)
    }
  }
  if (server.tickCount % 140 === 0) {
    try {
      warSappers()
    } catch (errSap) {
      console.error('[MKWAR] sappers error: ' + errSap)
    }
  }"""
if old_tick not in s:
    print('MISS: tick anchor')
    sys.exit(3)
s = s.replace(old_tick, new_tick, 1)

# manual blast command
old_cmd = """      .then(C.literal('status').executes(function (ctx) {"""
new_cmd = """      .then(C.literal('blast').executes(function (ctx) {
        var p = playerOf(ctx)
        if (!p) return 0
        war.level = p.level
        war.cx = Math.floor(p.x)
        war.cy = Math.floor(p.y)
        war.cz = Math.floor(p.z)
        var look = p.getLookAngle()
        var x = p.x + look.x() * 8
        var y = p.y + 0.2
        var z = p.z + look.z() * 8
        if (warBlast(x, y, z, 3.5, true)) {
          warFx(x, y, z, 'minecraft:entity.generic.explode', 'minecraft:explosion_emitter')
          p.tell('\\u00a7c[MKWAR] \\u5df2\\u5728\\u524d\\u65b9 8 \\u683c\\u5f15\\u7206\\uff08\\u5730\\u5f62\\u7834\\u574f\\u5f00\\u542f\\uff09\\u3002')
        } else {
          p.tell('\\u00a7c[MKWAR] \\u7206\\u70b8\\u5931\\u8d25\\uff0c\\u8be6\\u60c5\\u89c1\\u63a7\\u5236\\u53f0\\u3002')
        }
        return 1
      }))
      .then(C.literal('status').executes(function (ctx) {"""
if old_cmd not in s:
    print('MISS: command anchor')
    sys.exit(4)
s = s.replace(old_cmd, new_cmd, 1)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('patched', p)

# ---------------- gamerules.js ----------------
p2 = BASE + 'gamerules.js'
g = io.open(p2, encoding='utf-8').read()
old_g = "  showDeathMessages: true\n}"
new_g = """  showDeathMessages: true,
  // \u6218\u4e89\u6a21\u5757\u9700\u8981\u5730\u5f62\u7834\u574f\uff1a\u5141\u8bb8\u602a\u7269/\u7206\u70b8\u7834\u65b9\u3001\u4e0d\u8ba9\u542b\u706b\u5ef6\u70e7\u63a7\u5236\u5931\u63a7
  mobGriefing: true,
  tntExplodes: true,
  doFireTick: false
}"""
if old_g not in g:
    print('MISS: gamerules anchor')
    sys.exit(5)
g = g.replace(old_g, new_g, 1)
io.open(p2, 'w', encoding='utf-8', newline='\n').write(g)
print('patched', p2)
