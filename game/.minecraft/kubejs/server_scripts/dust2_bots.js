// priority: 78
// /mkbots [n|off] —— Dust2 枪械 AI：无主女仆 + TACZ 步枪，脚本驱动索敌 / 走位 / 点射
// 女仆用 idle 任务、AI 全脚本驱动（避免 TLM 脑内 TaskAttack 空目标 NPE 的坑）
;(function () {
  var Slots = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
  var A = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var Pos = Java.loadClass('net.minecraft.core.BlockPos')
  var Component = Java.loadClass('net.minecraft.network.chat.Component')
  var Particles = Java.loadClass('net.minecraft.core.particles.ParticleTypes')
  var Tasks = Java.loadClass('com.github.tartaricacid.touhoulittlemaid.entity.task.TaskManager')
  var Reg = Java.loadClass('net.minecraft.core.registries.Registries')
  var Source = Java.loadClass('net.minecraft.world.damagesource.DamageSource')
  var DamageTypes = Java.loadClass('net.minecraft.world.damagesource.DamageTypes')

  var maidId = 'touhou_little_maid:maid'
  var TAG = 'mkdust2bot'
  var BOT_HP = 40
  var BOT_DMG = 3.0
  var BOT_RANGE = 28
  var SHOT_CD = 16
  var RESPAWN_TICKS = 60
  // 生物移动速度属性 0.3 ≈ 5.6 格/秒，正好等于玩家冲刺（玩家 walkSpeed 0.1 走 4.317、冲刺 ×1.3）
  var BOT_SPEED_ATTR = 0.3
  var BOT_MOVE_SPEED = 1.0

  var state = { on: false, want: 0, nextRespawn: 0 }

  function rand(a, b) {
    return a + Math.floor(Math.random() * (b - a + 1))
  }

  function rifle() {
    var tag = NBT.compoundTag()
    tag.putString('GunId', 'tacz:ak47')
    tag.putString('GunFireMode', 'AUTO')
    tag.putInt('GunCurrentAmmoCount', 30)
    tag.putBoolean('HasBulletInBarrel', true)
    return Item.of('tacz:modern_kinetic_gun', tag)
  }

  function isAir(level, x, y, z) {
    try {
      var bs = level.getBlockState(Pos.containing(x, y, z))
      return bs && bs.isAir()
    } catch (err) {
      return true
    }
  }

  function freeY(level, x, y, z) {
    for (var dy = 0; dy <= 4; dy++) {
      if (isAir(level, x, y + dy, z) && isAir(level, x, y + dy + 1, z)) return y + dy
    }
    return y
  }

  function spawnPoints(level, player) {
    var info = global.mkDust2
    if (info && String(level.dimension) === String(info.dim)) {
      var pad = info.marks[1]
      var x = pad.x + rand(-7, 7)
      var z = pad.z + rand(-7, 7)
      return [Math.max(info.x0 + 1, Math.min(info.x1 - 1, x)), freeY(level, x, pad.y, z), z]
    }
    var px = Math.floor(player.x) + rand(-8, 8)
    var pz = Math.floor(player.z) + rand(-8, 8)
    return [px, freeY(level, px, Math.floor(player.y) + 1, pz), pz]
  }

  function spawnBot(level, player, idx) {
    var spot = spawnPoints(level, player)
    var bot = level.createEntity(maidId)
    if (!bot) return null
    bot.setPos(spot[0] + 0.5, spot[1], spot[2] + 0.5)
    bot.setPersistenceRequired()
    try {
      var t = Tasks.findTask('touhou_little_maid:idle')
      if (t.isPresent()) bot.setTask(t.get())
    } catch (errTask) {}
    try {
      bot.setCustomName(Component.literal('§cBOT ' + idx))
      bot.setCustomNameVisible(true)
    } catch (errName) {}
    try {
      bot.getAttribute(A.MAX_HEALTH).setBaseValue(BOT_HP)
      bot.setHealth(BOT_HP)
      bot.getAttribute(A.ATTACK_DAMAGE).setBaseValue(6)
      bot.getAttribute(A.FOLLOW_RANGE).setBaseValue(48)
      bot.getAttribute(A.MOVEMENT_SPEED).setBaseValue(BOT_SPEED_ATTR)
    } catch (errAttr) {}
    try {
      bot.setItemSlot(Slots.MAINHAND, rifle())
    } catch (errGun) {}
    try {
      bot.tags.add(TAG)
      level.addFreshEntity(bot)
    } catch (errAdd) {
      return null
    }
    try {
      bot.tags.add(TAG)
    } catch (errTag) {}
    // TLM 的 spawn 监听会重置属性，生成后再压一次（含移动速度）
    try {
      bot.getAttribute(A.MAX_HEALTH).setBaseValue(BOT_HP)
      bot.setHealth(BOT_HP)
      bot.getAttribute(A.ATTACK_DAMAGE).setBaseValue(6)
      bot.getAttribute(A.FOLLOW_RANGE).setBaseValue(48)
      bot.getAttribute(A.MOVEMENT_SPEED).setBaseValue(BOT_SPEED_ATTR)
      bot.setItemSlot(Slots.MAINHAND, rifle())
    } catch (errAttr2) {}
    return bot
  }

  function collect(level) {
    var bots = []
    var players = []
    for (var e of level.getAllEntities()) {
      if (!e.isAlive()) continue
      if (e.isPlayer()) {
        if (!e.isSpectator()) players.push(e)
      } else if (e.tags.contains(TAG)) {
        bots.push(e)
      }
    }
    return [bots, players]
  }

  function losClear(level, a, b) {
    var dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2]
    var len = Math.sqrt(dx * dx + dy * dy + dz * dz)
    if (len < 0.5) return true
    var n = Math.ceil(len / 0.55)
    for (var i = 1; i < n; i++) {
      var t = i / n
      var bs = level.getBlockState(Pos.containing(a[0] + dx * t, a[1] + dy * t, a[2] + dz * t))
      if (bs && !bs.isAir()) return false
    }
    return true
  }

  function tracer(level, a, b) {
    try {
      var dx = b[0] - a[0],
        dy = b[1] - a[1],
        dz = b[2] - a[2]
      var len = Math.sqrt(dx * dx + dy * dy + dz * dz)
      var n = Math.max(2, Math.min(36, Math.round(len / 1.4)))
      for (var i = 1; i <= n; i++) {
        var t = i / n
        level.sendParticles(Particles.END_ROD, a[0] + dx * t, a[1] + dy * t, a[2] + dz * t, 1, 0.01, 0.01, 0.01, 0.0)
      }
      level.sendParticles(Particles.CRIT, b[0], b[1], b[2], 6, 0.22, 0.22, 0.22, 0.04)
    } catch (errTracer) {}
  }

  function damage(level, bot, target, amount) {
    var d = bot.persistentData
    var types = ['MAGIC', 'MOB_ATTACK', 'ARROW']
    var holders
    try {
      holders = level.registryAccess().registryOrThrow(Reg.DAMAGE_TYPE)
    } catch (errReg) {
      d.putString('mkBotLastFail', '取伤害类型失败: ' + errReg)
      return false
    }
    var before = target.health
    for (var i = 0; i < types.length; i++) {
      var key = DamageTypes[types[i]]
      if (!key) continue
      try {
        var src = new Source(holders.getHolderOrThrow(key), bot, bot)
        try {
          target.invulnerableTime = 0
        } catch (errInv) {}
        try {
          target.hurt(src, amount)
        } catch (errHurt) {}
        var lost = before - target.health
        if (lost > 0) {
          d.putInt('mkBotShots', d.getInt('mkBotShots') + 1)
          d.putDouble('mkBotDmg', Math.round((d.getDouble('mkBotDmg') + lost) * 10) / 10)
          d.putString('mkBotLastFail', '')
          return true
        }
      } catch (errDmg) {
        d.putString('mkBotLastFail', types[i] + ' 抛错: ' + errDmg)
      }
    }
    // 原版伤害管线被整段吃掉（某些模组会拦 hurt）→ 直接扣血兜底
    try {
      var hp = target.health
      target.setHealth(Math.max(0, hp - amount))
      var lost2 = hp - target.health
      if (lost2 > 0) {
        d.putInt('mkBotShots', d.getInt('mkBotShots') + 1)
        d.putDouble('mkBotDmg', Math.round((d.getDouble('mkBotDmg') + lost2) * 10) / 10)
        d.putString('mkBotLastFail', '原版 hurt 无效，已用 setHealth 兜底扣血')
        return true
      }
    } catch (errSet) {
      d.putString('mkBotLastFail', 'setHealth 也失败: ' + errSet)
    }
    d.putString('mkBotLastFail', '所有伤害方式都被拦（hurt 返回但无掉血）')
    return false
  }
  function tickBot(level, bot, players, now) {
    var d = bot.persistentData
    var target = null
    var best = 1e9
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var dist = bot.distanceToEntity(p)
      if (dist < best) {
        best = dist
        target = p
      }
    }
    if (!target) return
    // 走位：远于 6 格就贴着地跑过去（绝不瞬移）
    if (best > 6) {
      if (now % 10 === 0) {
        try {
          bot.getNavigation().moveTo(target, BOT_MOVE_SPEED)
        } catch (errMove) {}
        // 卡住检测：位置几乎没变就跳一下 + 换个方向挪两步，避免死在墙角/箱子上
        var last = d.getDouble('mkBotX')
        var lastZ = d.getDouble('mkBotZ')
        var moved = Math.abs(bot.x - last) + Math.abs(bot.z - lastZ)
        if (last !== 0 && moved < 0.35) {
          try {
            bot.setDeltaMovement(bot.getDeltaMovement().x, 0.42, bot.getDeltaMovement().z)
            bot.hurtMarked = true
          } catch (errJump) {}
          try {
            var side = Math.floor(Math.random() * 4)
            var sx = bot.x + (side === 0 ? 2 : side === 1 ? -2 : 0)
            var sz = bot.z + (side === 2 ? 2 : side === 3 ? -2 : 0)
            bot.getNavigation().moveTo(sx, bot.y, sz, BOT_MOVE_SPEED)
          } catch (errSide) {}
        }
        d.putDouble('mkBotX', bot.x)
        d.putDouble('mkBotZ', bot.z)
      }
      try {
        bot.getLookControl().setLookAt(target, 30, 30)
      } catch (errLook) {}
    } else {
      try {
        bot.getLookControl().setLookAt(target, 30, 30)
      } catch (errLook2) {}
    }
    if (best > BOT_RANGE) return
    if (now < d.getLong('mkBotNext')) return
    var eye = [bot.x, bot.y + 1.45, bot.z]
    var tp = [target.x, target.y + target.bbHeight * 0.62, target.z]
    if (!losClear(level, eye, tp)) return
    d.putLong('mkBotNext', now + SHOT_CD + rand(-4, 4))
    try {
      bot.swing('main_hand')
    } catch (errSwing) {}
    tracer(level, eye, tp)
    try {
      var srv = bot.level.server
      if (srv) {
        srv.runCommandSilent(
          'execute in ' + String(bot.level.dimension) + ' run playsound minecraft:entity.firework_rocket.blast players @a ' +
            bot.x + ' ' + bot.y + ' ' + bot.z + ' 0.9 1.35'
        )
      }
    } catch (errSnd) {}
    // 10% 打偏，避免变成无解狙击手
    if (Math.random() < 0.1) return
    damage(level, bot, target, BOT_DMG)
  }

  ServerEvents.tick(function (event) {
  if (global.mkLite === true) return // [MKPERF-LITE]
    if (!state.on) return
    var server = event.server
    try {
      // 性能：只处理「有玩家的维度」，且 bot 列表每 20 tick 才重建一次
      var now = server.tickCount
      state.scan = (state.scan || 0) + 1
      var rebuild = (state.scan % 20 === 1) || !state.cache
      if (rebuild) state.cache = {}
      var groups = {}
      var pl = server.players
      for (var pi = 0; pi < pl.size(); pi++) {
        var pp = pl.get(pi)
        if (pp.isSpectator()) continue
        var dk = String(pp.level.dimension)
        if (!groups[dk]) groups[dk] = { level: pp.level, players: [] }
        groups[dk].players.push(pp)
      }
      for (var dk2 in groups) {
        var level = groups[dk2].level
        var players = groups[dk2].players
        var bots = state.cache[dk2]
        if (!bots || rebuild) {
          var pair0 = collect(level)
          bots = pair0[0]
          state.cache[dk2] = bots
        }
        if (!players.length) continue
        if (bots.length < state.want && now >= state.nextRespawn) {
          state.nextRespawn = now + RESPAWN_TICKS
          spawnBot(level, players[0], bots.length + 1)
          var pair1 = collect(level)
          bots = pair1[0]
          state.cache[dk2] = bots
        }
        for (var i = 0; i < bots.length; i++) {
          try {
            tickBot(level, bots[i], players, now)
          } catch (errBot) {
            console.error('[MKBOTS] tick 失败: ' + errBot)
          }
        }
      }
    } catch (errTick) {
      console.error('[MKBOTS] 循环失败: ' + errTick)
    }
  })

  function clearAll(server) {
    var n = 0
    var it = server.getAllLevels().iterator()
    while (it.hasNext()) {
      var level = it.next()
      var pair = collect(level)
      for (var i = 0; i < pair[0].length; i++) {
        try {
          pair[0][i].discard()
          n++
        } catch (err) {}
      }
    }
    return n
  }

  ServerEvents.commandRegistry(function (event) {
    var L = event.commands.literal
    var root = L('mkbots').executes(function (ctx) {
      return runBots(ctx, 4)
    })
    root.then(
      L('off').executes(function (ctx) {
        var player = ctx.source.player
        var n = clearAll(ctx.source.server)
        state.on = false
        state.want = 0
        if (player) player.tell('§a已清除 §f' + n + ' §a个枪械 AI。')
        return 1
      })
    )
    root.then(
      L('debug').executes(function (ctx) {
        var player = ctx.source.player
        if (!player) return 0
        var level = player.level
        var pair = collect(level)
        var bots = pair[0]
        var now = ctx.source.server.tickCount
        player.tell('§e[MKBOTS] §7开关 §f' + state.on + '§7，目标 §f' + state.want + '§7，当前实体 §f' + bots.length + '§7，tick §f' + now)
        if (!bots.length) {
          player.tell('§c没有 BOT 实体——被清掉了或没生成成功。重跑 §f/mkbots 4')
          return 1
        }
        for (var i = 0; i < bots.length; i++) {
          var b = bots[i]
          var dist = b.distanceToEntity(player)
          var eye = [b.x, b.y + 1.45, b.z]
          var chest = [player.x, player.y + player.bbHeight * 0.62, player.z]
          var los = losClear(level, eye, chest)
          var next = b.persistentData.getLong('mkBotNext')
          player.tell(
            '§7#' + (i + 1) + ' §f' + b.getX().toFixed(1) + ',' + b.getY().toFixed(1) + ',' + b.getZ().toFixed(1) +
              ' §7距 §f' + dist.toFixed(1) + ' §7视线 §f' + (los ? '通' : '挡') +
              ' §7冷却 §f' + Math.max(0, next - now) + 't §7速度 §f' + b.getAttributeValue(A.MOVEMENT_SPEED).toFixed(3) + ' §7血 §f' + Math.ceil(b.health) + '/' + Math.ceil(b.maxHealth)
          )
          player.tell(
            '§8   └ 命中 §f' + b.persistentData.getInt('mkBotShots') + '§8 次，累计伤害 §f' + b.persistentData.getDouble('mkBotDmg') +
              (b.persistentData.getString('mkBotLastFail') ? ' §c失败原因: §7' + b.persistentData.getString('mkBotLastFail') : '')
          )
        }
        player.tell('§7你当前模式：§f' + (player.isCreative() ? '创造' : player.isSpectator() ? '旁观' : '生存') + '§7（创造/旁观时 bots 能开枪但打不掉血）')
        return 1
      })
    )
    root.then(
      L('testdmg').executes(function (ctx) {
        var player = ctx.source.player
        if (!player) return 0
        var level = player.level
        var h0 = player.health
        player.tell('§e[MKBOTS] 伤害自检：初始 HP §f' + h0 + '§7，模式 §f' + (player.isCreative() ? '创造' : '生存'))
        var holders = level.registryAccess().registryOrThrow(Reg.DAMAGE_TYPE)
        var kinds = ['MAGIC', 'MOB_ATTACK', 'ARROW']
        for (var i = 0; i < kinds.length; i++) {
          var key = DamageTypes[kinds[i]]
          try {
            var b = player.health
            try {
              player.invulnerableTime = 0
            } catch (e1) {}
            var ret = false
            try {
              ret = player.hurt(new Source(holders.getHolderOrThrow(key), player, player), 2)
            } catch (e2) {
              player.tell('§c  ' + kinds[i] + ' 抛错：§7' + e2)
              continue
            }
            player.tell('§7  ' + kinds[i] + '：返回 §f' + ret + '§7，实际掉血 §f' + (b - player.health).toFixed(2))
          } catch (e3) {
            player.tell('§c  ' + kinds[i] + ' 异常：§7' + e3)
          }
        }
        try {
          player.setHealth(h0)
        } catch (e4) {}
        player.tell('§7  setHealth 通道：§f' + (player.maxHealth > 0 ? '可用' : '未知') + '§7（HP 已恢复）')
        return 1
      })
    )    // 数量用子字面量（与仓库其它脚本一致，避免依赖命令参数类型 API）
    var counts = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
    for (var i = 0; i < counts.length; i++) {
      ;(function (n) {
        root.then(
          L(String(n)).executes(function (ctx) {
            return runBots(ctx, n)
          })
        )
      })(counts[i])
    }
    event.register(root)
  })

  function runBots(ctx, count) {
    var player = ctx.source.player
    if (!player) {
      console.warn('[MKBOTS] 必须在游戏里执行')
      return 0
    }
    var want = Math.max(1, Math.min(10, count))
    clearAll(ctx.source.server)
    state.on = true
    state.want = want
    state.nextRespawn = 0
    var level = player.level
    var made = 0
    for (var i = 0; i < want; i++) {
      if (spawnBot(level, player, i + 1)) made++
    }
    player.tell('§c[Dust2 AI] §f已生成 §c' + made + '§f 名持枪 BOT（§7最多 §f' + want + '§7 名，死了自动补，§f/mkbots off§7 清除）')
    player.tell('§7它们举着 AK-47 找你，28 格内点射（3 点/发）；想试枪就切生存站开阔地')
    return 1
  }
})()
