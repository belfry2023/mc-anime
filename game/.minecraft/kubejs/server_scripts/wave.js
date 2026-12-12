// priority: 25
// =====================================================================
// /mkwave —— 战斗浪潮：玩家 + 自己的女仆小队，一波波顶住越来越强的敌人
// /mkprog —— 咒力解锁：用浪潮挣来的咒力点永久强化小队
// ---------------------------------------------------------------------
// 命令：
//   /mkwave                 状态（同 status）
//   /mkwave start [波数]     开打，默认 10 波；第 5/10/15… 波是首领波
//   /mkwave endless          无尽模式（波数不封顶，直到你死或 /mkwave stop）
//   /mkwave stop             结束并清场
//   /mkwave status           进度、场上敌人、击杀、咒力
//   /mkprog                  解锁面板（咒力点 / 各节点等级 / 下一级花费）
//   /mkprog up <节点>         花咒力升级（fury vigor flow bond ult loot domain）
//   /mkprog add <数量>        调试：给自己加咒力点
//   /mkprog reset            清空解锁与点数
// ---------------------------------------------------------------------
// 依赖：global.mkSquad（army.js）、global.mkJutsu（jujutsu.js）、
//       global.mkSq（squad_combo.js）、global.mkFX（combat_fx.js）。
//       这些 global 只在函数体内取用，加载顺序不影响本文件。
// 注意：本文件只写 persistentData 约定键，不改任何既有脚本。
// =====================================================================
;(function () {
  var A = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var Pos = Java.loadClass('net.minecraft.core.BlockPos')
  var Dir = Java.loadClass('net.minecraft.core.Direction')
  var UUID = Java.loadClass('java.util.UUID')
  var IntArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType')
  var StrArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')

  // ===================================================================
  // 一、/mkprog 咒力解锁
  // ===================================================================
  var NODES = {
    fury: { label: '狂怒', max: 5, costs: [40, 80, 140, 200, 280], effect: '女仆伤害 +5%/级' },
    vigor: { label: '体魄', max: 5, costs: [40, 80, 140, 200, 280], effect: '女仆生命 +8%/级' },
    flow: { label: '咒力', max: 5, costs: [40, 80, 140, 200, 280], effect: '咒力上限 +20%/级' },
    bond: { label: '羁绊', max: 3, costs: [100, 200, 300], effect: '羁绊效果 +10%/级' },
    ult: { label: '大招精通', max: 3, costs: [120, 240, 360], effect: '大招冷却 -10%/级' },
    loot: { label: '战利品', max: 3, costs: [80, 160, 240], effect: '掉落数量 +25%/级' },
    domain: { label: '领域', max: 3, costs: [150, 300, 450], effect: '领域持续 +0.5 秒/级' }
  }
  var NODE_IDS = ['fury', 'vigor', 'flow', 'bond', 'ult', 'loot', 'domain']

  function progPoints(p) {
    return p.persistentData.getInt('mkProg')
  }
  function progLevel(p, node) {
    if (!NODES[node]) return 0
    var lv = p.persistentData.getInt('mkProg_' + node)
    if (lv < 0) lv = 0
    if (lv > NODES[node].max) lv = NODES[node].max
    return lv
  }
  function progCost(p, node) {
    var n = NODES[node]
    if (!n) return -1
    var lv = progLevel(p, node)
    return lv >= n.max ? -1 : n.costs[lv]
  }
  function progAdd(p, n) {
    if (!p || !p.isPlayer()) return 0
    var d = p.persistentData
    var add = Math.floor(n)
    var pts = d.getInt('mkProg') + add
    if (pts < 0) pts = 0
    d.putInt('mkProg', pts)
    if (add > 0) d.putInt('mkProgTotal', d.getInt('mkProgTotal') + add)
    return pts
  }
  // 把节点等级翻译成别的脚本能读的 persistentData；顺手给女仆挂上。
  function progSync(p) {
    if (!p || !p.isPlayer()) return
    var d = p.persistentData
    var fury = progLevel(p, 'fury')
    var vigor = progLevel(p, 'vigor')
    var flow = progLevel(p, 'flow')
    var bond = progLevel(p, 'bond')
    var ult = progLevel(p, 'ult')
    var loot = progLevel(p, 'loot')
    var domain = progLevel(p, 'domain')
    d.putInt('mkProgFury', fury)
    d.putInt('mkProgVigor', vigor)
    d.putInt('mkProgFlow', flow)
    d.putInt('mkProgBond', bond)
    d.putInt('mkProgUlt', ult)
    d.putInt('mkProgLoot', loot)
    d.putInt('mkProgDomain', domain)
    d.putDouble('mkUltMul', 1 - ult * 0.1) // 大招冷却倍率（0.7~1.0）
    d.putDouble('mkProgAtkMul', 1 + fury * 0.05) // 女仆伤害倍率
    d.putDouble('mkProgHpMul', 1 + vigor * 0.08) // 女仆生命倍率
    d.putDouble('mkProgFlowMul', 1 + flow * 0.2) // 咒力上限倍率
    d.putDouble('mkProgBondMul', 1 + bond * 0.1) // 羁绊效果倍率
    d.putDouble('mkProgDomainSec', domain * 0.5) // 领域额外持续（秒）
    var sq = global.mkSquad
    if (!sq || !sq.roles || !sq.get) return
    Object.keys(sq.roles).forEach(function (key) {
      var m = sq.get(p, key)
      if (!m) return
      try {
        m.persistentData.putInt('mkProgAtk', fury * 5) // 0~25，jujutsu 伤害结算读这个
        m.persistentData.putInt('mkProgHp', vigor) // 0~5
        m.persistentData.putDouble('mkProgHpMul', 1 + vigor * 0.08)
        m.persistentData.putDouble('mkProgAtkMul', 1 + fury * 0.05)
        m.persistentData.putDouble('mkProgBondMul', 1 + bond * 0.1)
      } catch (err) {}
    })
  }
  function progPanel(p) {
    var pts = progPoints(p)
    var total = p.persistentData.getInt('mkProgTotal')
    p.tell('§b===== 咒力解锁 =====')
    p.tell('§7可用咒力 §e' + pts + ' §7· 累计获得 §e' + total)
    NODE_IDS.forEach(function (id) {
      var n = NODES[id]
      var lv = progLevel(p, id)
      var cost = lv >= n.max ? -1 : n.costs[lv]
      var head = '§' + (lv > 0 ? 'a' : '7') + n.label + ' §f' + lv + '/' + n.max
      var tail = cost < 0 ? '§a已满级' : '§7下一级 §e' + cost
      p.tell(head + ' §7· ' + n.effect + ' §7· ' + tail)
    })
    p.tell('§7升级 §e/mkprog up <节点>§7；节点：§ffury vigor flow bond ult loot domain')
    p.tell('§7浪潮里每清空一波 §b+15 §7咒力、每击杀 §b+1 §7，§e/mkwave start §7开打。')
  }
  function progUp(p, raw) {
    var node = String(raw || '').toLowerCase()
    if (!NODES[node]) {
      p.tell('§e未知节点：§f' + raw + '§7。可用：§f' + NODE_IDS.join(' / '))
      return 0
    }
    var n = NODES[node]
    var lv = progLevel(p, node)
    if (lv >= n.max) {
      p.tell('§7' + n.label + ' 已经是满级（' + n.max + '/' + n.max + '）。')
      return 0
    }
    var cost = n.costs[lv]
    var pts = progPoints(p)
    if (pts < cost) {
      p.tell('§c咒力不足：' + n.label + ' 下一级需要 §e' + cost + '§c，你只有 §e' + pts + '§c。')
      return 0
    }
    progAdd(p, -cost)
    p.persistentData.putInt('mkProg_' + node, lv + 1)
    progSync(p)
    p.tell(
      '§a解锁 §f' +
        n.label +
        ' §a→ §fLv.' +
        (lv + 1) +
        '/' +
        n.max +
        ' §7· ' +
        n.effect +
        ' §7· 剩余咒力 §e' +
        progPoints(p)
    )
    return 1
  }
  function progReset(p) {
    var d = p.persistentData
    d.putInt('mkProg', 0)
    d.putInt('mkProgTotal', 0)
    NODE_IDS.forEach(function (id) {
      d.putInt('mkProg_' + id, 0)
    })
    progSync(p)
    p.tell('§7已重置咒力点数与全部解锁节点。')
  }

  // 给别的脚本用（浪潮奖励、面板、伤害结算）
  global.mkProg = {
    add: progAdd,
    points: progPoints,
    level: progLevel,
    cost: progCost,
    ultMul: function (p) {
      return 1 - progLevel(p, 'ult') * 0.1
    },
    sync: progSync,
    reset: progReset,
    nodes: NODES
  }

  // ===================================================================
  // 二、/mkwave 战斗浪潮
  // ===================================================================
  var WAVE_GAP = 5 // 波与波之间、以及第一波的倒计时（秒）
  var CLEAR_POINTS = 15 // 清空一波的咒力奖励
  var SPAWN_TRIES = 12 // 找站立点的最大尝试次数
  var WAVE_TIMEOUT = 180 // 单波超时（秒），防止有敌人卡住不结束
  var LOOT = [
    'minecraft:diamond',
    'minecraft:emerald',
    'minecraft:golden_apple',
    'minecraft:cooked_beef',
    'minecraft:iron_block'
  ]
  var MOD_IDS = ['fury', 'hardened', 'swift', 'armor', 'regen']
  var MOD_NAME = { fury: '狂暴', hardened: '硬化', swift: '疾行', armor: '铁甲', regen: '再生' }
  var BASE_POOL = [
    'minecraft:zombie',
    'minecraft:skeleton',
    'minecraft:spider',
    'minecraft:pillager',
    'minecraft:witch'
  ]

  var WAVE = {
    active: false,
    state: 'idle', // idle | countdown | fighting
    wave: 0,
    maxWaves: 10,
    endless: false,
    playerId: '',
    dim: '',
    level: null,
    nextAt: 0,
    deadline: 0,
    kills: 0,
    gained: 0,
    tracked: [],
    mods: [],
    boss: false
  }

  function currentPlayer(server) {
    if (!WAVE.playerId) return null
    try {
      var byId = server.playerList.getPlayer(UUID.fromString(WAVE.playerId))
      if (byId) return byId
    } catch (err) {}
    try {
      var found = null
      server.players.forEach(function (p) {
        if (found) return
        if (String(p.uuid) === WAVE.playerId) found = p
      })
      return found
    } catch (err) {
      return null
    }
  }
  // 底部状态条（actionbar），不刷聊天栏
  function bar(p, text) {
    if (!p || !p.isPlayer()) return
    try {
      p.displayClientMessage(Text.of(text), true)
    } catch (err) {}
  }
  function poolFor(wave) {
    var pool = BASE_POOL.slice()
    if (wave >= 4) pool.push('minecraft:blaze')
    if (wave >= 6) pool.push('minecraft:wither_skeleton')
    return pool
  }
  function rollMods(n) {
    var count = n || 1 + (Math.random() < 0.5 ? 1 : 0)
    var out = []
    for (var i = 0; i < count; i++) out.push(MOD_IDS[Math.floor(Math.random() * MOD_IDS.length)])
    return out
  }
  function modCount(mods, id) {
    var n = 0
    for (var i = 0; i < mods.length; i++) if (mods[i] === id) n++
    return n
  }
  function modText(mods) {
    var seen = {}
    var order = []
    mods.forEach(function (m) {
      if (seen[m] === undefined) {
        seen[m] = 1
        order.push(m)
      } else seen[m]++
    })
    return order
      .map(function (m) {
        return MOD_NAME[m] + (seen[m] > 1 ? '×' + seen[m] : '')
      })
      .join(' / ')
  }
  // 向下扫地面：从 y+6 找到 y-16，要求脚下方块能站人、脚部空间无碰撞无液体
  function groundSpot(level, x, y, z, e) {
    var bx = Math.floor(x)
    var bz = Math.floor(z)
    for (var dy = 6; dy >= -16; dy--) {
      var by = Math.floor(y) + dy
      var below = Pos.containing(bx, by - 1, bz)
      var state
      try {
        state = level.getBlockState(below)
      } catch (err) {
        return null
      }
      if (!state || state.isAir()) continue
      var sturdy = false
      try {
        sturdy = state.isFaceSturdy(level, below, Dir.UP)
      } catch (err) {
        sturdy = false
      }
      if (!sturdy) continue
      var box = e.boundingBox.move(bx + 0.5 - e.x, by - e.y, bz + 0.5 - e.z)
      var ok = false
      try {
        ok = level.noCollision(e, box) && !level.containsAnyLiquid(box)
      } catch (err) {
        ok = false
      }
      if (ok) return [bx, by, bz]
    }
    return null
  }
  // 玩家周围 10~18 格圆环上随机找站立点，最多 12 次
  function findSpawnSpot(p, e) {
    for (var i = 0; i < SPAWN_TRIES; i++) {
      var ang = Math.random() * Math.PI * 2
      var r = 10 + Math.random() * 8
      var x = p.x + Math.cos(ang) * r
      var z = p.z + Math.sin(ang) * r
      var spot = groundSpot(p.level, x, p.y, z, e)
      if (spot) return spot
    }
    return null
  }
  // 基础面板 + 词条（词条可重复叠加）
  function tune(e, baseHp, baseAtk, mods) {
    var hard = modCount(mods, 'hardened')
    var fury = modCount(mods, 'fury')
    var swift = modCount(mods, 'swift')
    var armor = modCount(mods, 'armor')
    var regen = modCount(mods, 'regen')
    var hp = baseHp * Math.pow(1.6, hard)
    var atk = baseAtk * Math.pow(1.4, fury)
    try {
      var aHp = e.getAttribute(A.MAX_HEALTH)
      if (aHp) aHp.setBaseValue(hp)
      var aAtk = e.getAttribute(A.ATTACK_DAMAGE)
      if (aAtk) aAtk.setBaseValue(atk)
      var aSpd = e.getAttribute(A.MOVEMENT_SPEED)
      if (aSpd && swift > 0) aSpd.setBaseValue(aSpd.getBaseValue() * Math.pow(1.3, swift))
      var aArm = e.getAttribute(A.ARMOR)
      if (aArm && armor > 0) aArm.setBaseValue(aArm.getBaseValue() + 6 * armor)
      var aFollow = e.getAttribute(A.FOLLOW_RANGE)
      if (aFollow && aFollow.getBaseValue() < 48) aFollow.setBaseValue(48)
      e.setHealth(hp)
    } catch (err) {
      console.info('[MKWAVE] 属性写入失败: ' + err)
    }
    if (regen > 0) {
      try {
        e.addTag('mk_wave_regen')
        e.persistentData.putInt('mkWaveRegen', regen)
      } catch (err) {}
    }
    return [hp, atk]
  }
  function markMob(e) {
    e.addTag('mk_wave_mob')
    try {
      e.setPersistenceRequired()
    } catch (err) {}
  }
  function purge(level) {
    if (!level) return 0
    var n = 0
    var list = []
    try {
      for (var e of level.getAllEntities()) list.push(e)
    } catch (err) {
      return 0
    }
    list.forEach(function (e) {
      try {
        if (e && !e.isRemoved() && e.tags.contains('mk_wave_mob')) {
          e.discard()
          n++
        }
      } catch (err) {}
    })
    return n
  }
  function countNear(p, r) {
    var n = 0
    if (!p) return 0
    try {
      var list = p.level.getEntitiesWithin(p.boundingBox.inflate(r))
      list.forEach(function (e) {
        if (e && !e.isRemoved() && e.isAlive() && e.tags.contains('mk_wave_mob')) n++
      })
    } catch (err) {}
    return n
  }
  function healSquad(p, pct) {
    var sq = global.mkSquad
    if (!sq || !sq.roles || !sq.get) return 0
    var n = 0
    Object.keys(sq.roles).forEach(function (key) {
      var m = sq.get(p, key)
      if (!m || !m.isAlive()) return
      try {
        m.setHealth(Math.min(m.maxHealth, m.health + m.maxHealth * pct))
        n++
      } catch (err) {}
    })
    return n
  }
  function giveLoot(p, wave) {
    var lootLv = progLevel(p, 'loot')
    var count = 2 + (Math.random() < 0.35 ? 1 : 0)
    var names = []
    for (var i = 0; i < count; i++) {
      var id = LOOT[Math.floor(Math.random() * LOOT.length)]
      var stack = 1 + Math.floor(wave / 3) + Math.floor(Math.random() * 2)
      stack = Math.max(1, Math.floor(stack * (1 + lootLv * 0.25)))
      try {
        p.give(Item.of(id, stack))
        names.push(String(id).replace('minecraft:', '') + '×' + stack)
      } catch (err) {}
    }
    return names
  }

  // ---- 开波 / 刷怪 ----
  function spawnWave(server, p) {
    WAVE.wave++
    var wave = WAVE.wave
    var boss = wave % 5 === 0
    WAVE.boss = boss
    WAVE.state = 'fighting'
    var waveMods = rollMods()
    var mods = boss ? waveMods.concat(rollMods(2)) : waveMods
    WAVE.mods = mods
    WAVE.tracked = []
    var spawned = 0

    if (boss) {
      var b = null
      try {
        b = p.level.createEntity('minecraft:ravager')
      } catch (err) {
        b = null
      }
      if (b) {
        var spot = findSpawnSpot(p, b)
        if (!spot) spot = [Math.floor(p.x), Math.floor(p.y) + 1, Math.floor(p.z)]
        b.setPos(spot[0] + 0.5, spot[1], spot[2] + 0.5)
        var bossStats = tune(b, 120 + wave * 40, 10 + wave, mods)
        b.setCustomName(Text.of('§4浪潮首领 · 第' + wave + '波'))
        b.setCustomNameVisible(true)
        b.addTag('mk_boss')
        markMob(b)
        var added = false
        try {
          added = p.level.addFreshEntity(b)
        } catch (err) {
          added = false
        }
        if (added) {
          WAVE.tracked.push(b)
          spawned = 1
          p.tell(
            '§4[首领] §f浪潮首领 · 第' +
              wave +
              '波 §7· 生命 §f' +
              Math.ceil(bossStats[0]) +
              ' §7· 攻击 §f' +
              (Math.round(bossStats[1] * 10) / 10)
          )
        }
      }
    } else {
      var count = 4 + wave
      var pool = poolFor(wave)
      for (var i = 0; i < count; i++) {
        var id = pool[Math.floor(Math.random() * pool.length)]
        var e = null
        try {
          e = p.level.createEntity(id)
        } catch (err) {
          e = null
        }
        if (!e) continue
        var at = findSpawnSpot(p, e)
        if (!at) continue
        e.setPos(at[0] + 0.5, at[1], at[2] + 0.5)
        tune(e, 20 * (1 + wave * 0.25), 4 + wave * 0.8, mods)
        markMob(e)
        var ok = false
        try {
          ok = p.level.addFreshEntity(e)
        } catch (err) {
          ok = false
        }
        if (ok) {
          WAVE.tracked.push(e)
          spawned++
        }
      }
    }

    if (spawned <= 0) {
      p.tell('§e周围 10~18 格内找不到可站立的地面，本波取消。到平地再试。')
      finish(server, p, '无法生成敌人')
      return
    }

    WAVE.deadline = server.tickCount + WAVE_TIMEOUT * 20
    WAVE.nextAt = 0
    var label = boss ? '首领 §c1 只' : '敌人 §e' + spawned + ' 只'
    p.tell('§c第 ' + wave + ' 波 §7· 词条：§f' + modText(mods) + ' §7· ' + label)
    p.tell('§7清空全部敌人 → §b+' + CLEAR_POINTS + ' 咒力§7，女仆回 30% 血，掉落战利品。')
  }

  // ---- 击杀结算：上一刻还活着、这一刻死了 = +1 击杀 +1 咒力 ----
  function reapKills(server) {
    if (!WAVE.active) return
    var p = currentPlayer(server)
    var alive = []
    var killed = 0
    WAVE.tracked.forEach(function (e) {
      if (e && !e.isRemoved() && e.isAlive()) {
        alive.push(e)
        try {
          e.persistentData.putInt('mkWaveHp', Math.ceil(e.health))
        } catch (err) {}
      } else {
        killed++
      }
    })
    WAVE.tracked = alive
    if (killed <= 0) return
    WAVE.kills += killed
    if (p) {
      progAdd(p, killed)
      WAVE.gained += killed
    }
  }
  // ---- 再生词条：每 2 秒回 2% 最大生命（可叠加） ----
  function regenTick() {
    WAVE.tracked.forEach(function (e) {
      if (!e || e.isRemoved() || !e.isAlive()) return
      var lv = 0
      try {
        lv = e.persistentData.getInt('mkWaveRegen')
      } catch (err) {
        return
      }
      if (lv <= 0) return
      try {
        var max = e.maxHealth
        e.setHealth(Math.min(max, e.health + max * 0.02 * lv))
      } catch (err) {}
    })
  }

  // ---- 清空一波 ----
  function clearWave(server, p) {
    var wave = WAVE.wave
    WAVE.state = 'idle'
    WAVE.deadline = 0
    WAVE.tracked = []
    progAdd(p, CLEAR_POINTS)
    WAVE.gained += CLEAR_POINTS
    var healed = healSquad(p, 0.3)
    var loot = giveLoot(p, wave)
    p.tell('§a第 ' + wave + ' 波清空 §7· §b+' + CLEAR_POINTS + ' 咒力 §7· 女仆回血 §f' + healed + ' 人')
    if (loot.length) p.tell('§e战利品：§f' + loot.join('§7、§f'))
    try {
      var fx = global.mkFX
      if (fx && fx.play) fx.play(p, 'phase', null, p)
    } catch (err) {}
    if (!WAVE.endless && wave >= WAVE.maxWaves) {
      finish(server, p, '通关')
      return
    }
    WAVE.state = 'countdown'
    WAVE.nextAt = server.tickCount + WAVE_GAP * 20
  }
  function timeoutWave(server, p) {
    var left = 0
    WAVE.tracked.forEach(function (e) {
      if (e && !e.isRemoved()) {
        try {
          e.discard()
        } catch (err) {}
        left++
      }
    })
    WAVE.tracked = []
    purge(WAVE.level)
    p.tell('§7第 ' + WAVE.wave + ' 波超时（' + WAVE_TIMEOUT + ' 秒），残余 §f' + left + '§7 只敌人已撤离，按清空结算。')
    clearWave(server, p)
  }

  // ---- 开始 / 结束 ----
  function startWave(p, waves, endless) {
    if (!p || !p.isPlayer()) return 0
    if (WAVE.active) {
      p.tell('§e浪潮进行中（第 ' + WAVE.wave + '/' + (WAVE.endless ? '∞' : WAVE.maxWaves) + ' 波），先 §f/mkwave stop§e。')
      return 0
    }
    var n = Math.floor(Number(waves)) || 10
    if (n < 1) n = 10
    if (n > 200) n = 200
    WAVE.active = true
    WAVE.state = 'countdown'
    WAVE.wave = 0
    WAVE.maxWaves = endless ? 9999 : n
    WAVE.endless = !!endless
    WAVE.kills = 0
    WAVE.gained = 0
    WAVE.mods = []
    WAVE.boss = false
    WAVE.tracked = []
    WAVE.playerId = String(p.uuid)
    WAVE.level = p.level
    WAVE.dim = String(p.level.dimension)
    WAVE.deadline = 0
    WAVE.nextAt = p.server.tickCount + WAVE_GAP * 20
    p.tell('§c[浪潮] §f' + (endless ? '无尽模式' : '共 ' + n + ' 波') + '§7 · 每波间隔 §f' + WAVE_GAP + ' 秒 · §c第 5/10/15… 波为首领波')
    var sq = global.mkSquad
    if (sq && sq.roles && sq.get) {
      var cnt = 0
      Object.keys(sq.roles).forEach(function (k) {
        if (sq.get(p, k)) cnt++
      })
      p.tell('§7女仆小队 §f' + cnt + '/4 §7人参战' + (cnt === 0 ? '（先用 §e/mkarmy §7签约）' : '') + '§7，第一波 §f' + WAVE_GAP + ' §7秒后到。')
    }
    return 1
  }
  function finish(server, p, reason) {
    if (!WAVE.active) return 0
    var wave = WAVE.wave
    var kills = WAVE.kills
    var gained = WAVE.gained
    var lvl = WAVE.level
    WAVE.active = false
    WAVE.state = 'idle'
    WAVE.tracked = []
    var cleared = purge(lvl)
    if (p) {
      bar(p, '')
      p.tell('§6===== 浪潮结束 · ' + reason + ' =====')
      p.tell('§7到达 §e' + wave + ' §7波 · 击杀 §e' + kills + ' §7只 · 获得咒力 §e+' + gained)
      p.tell('§7现有咒力 §e' + progPoints(p) + '§7，用 §e/mkprog §7解锁强化。')
    }
    WAVE.maxWaves = 10
    WAVE.wave = 0
    WAVE.kills = 0
    WAVE.gained = 0
    WAVE.mods = []
    WAVE.boss = false
    WAVE.level = null
    WAVE.playerId = ''
    WAVE.dim = ''
    WAVE.nextAt = 0
    WAVE.deadline = 0
    WAVE.endless = false
    console.info('[MKWAVE] 结束：' + reason + '，波数 ' + wave + '，击杀 ' + kills + '，清场 ' + cleared)
    return 1
  }
  function statusOf(server, p) {
    if (!p) return 0
    if (!WAVE.active) {
      var n = purge(p.level)
      p.tell(
        '§7[浪潮] 没有进行中的浪潮。' +
          (n ? '（顺手清掉了 §f' + n + ' §7只残留敌人）' : '') +
          '§e/mkwave start [波数]§7 或 §e/mkwave endless§7 开打。'
      )
      return 1
    }
    var near = countNear(p, 24)
    var label = WAVE.state === 'countdown' ? '倒计时' : '战斗中'
    p.tell(
      '§c[浪潮] §f第 ' +
        WAVE.wave +
        '/' +
        (WAVE.endless ? '∞' : WAVE.maxWaves) +
        ' 波 §7· ' +
        label +
        ' §7· 敌人 §f' +
        near +
        ' §7· 击杀 §f' +
        WAVE.kills +
        ' §7· 咒力 §b+' +
        WAVE.gained
    )
    if (WAVE.state === 'countdown') {
      p.tell('§7下一波还有 §e' + Math.max(0, Math.ceil((WAVE.nextAt - server.tickCount) / 20)) + ' §7秒。')
    } else if (WAVE.mods.length) {
      p.tell('§7本波词条：§f' + modText(WAVE.mods) + (WAVE.boss ? ' §7· §4首领波' : ''))
    }
    return 1
  }
  function stopWave(server, p) {
    if (!WAVE.active) {
      var n = purge(p ? p.level : null)
      if (p) {
        p.tell(n ? '§7浪潮没开，已清掉场上 §f' + n + ' §7只浪潮敌人。' : '§7当前没有进行中的浪潮。')
      }
      return 0
    }
    return finish(server, p, '手动停止')
  }

  // ---- 每秒驱动 ----
  function waveSecond(server) {
    var p = currentPlayer(server)
    if (!p) return // 玩家离线：暂停推进（不清场，等他回来）
    if (!p.isAlive()) {
      finish(server, p, '你阵亡了')
      return
    }
    if (String(p.level.dimension) !== WAVE.dim) {
      finish(server, p, '你离开了当前维度')
      return
    }
    var t = server.tickCount
    if (WAVE.state === 'countdown') {
      var left = Math.ceil((WAVE.nextAt - t) / 20)
      if (left <= 0) {
        spawnWave(server, p)
        return
      }
      if (left <= WAVE_GAP) {
        bar(p, '§e第 ' + (WAVE.wave + 1) + ' 波 §7· §f' + left + ' §7秒后开始')
      }
      return
    }
    if (WAVE.state === 'fighting') {
      var alive = 0
      WAVE.tracked.forEach(function (e) {
        if (e && !e.isRemoved() && e.isAlive()) alive++
      })
      var near = alive
      if (alive === 0) near = countNear(p, 24)
      if (alive === 0 && near === 0) {
        clearWave(server, p)
        return
      }
      if (WAVE.deadline > 0 && t > WAVE.deadline) {
        timeoutWave(server, p)
        return
      }
      bar(p, '§c第 ' + WAVE.wave + '/' + (WAVE.endless ? '∞' : WAVE.maxWaves) + ' 波 §7· 敌人 §f' + near + ' §7· 击杀 §f' + WAVE.kills)
    }
  }

  ServerEvents.tick(function (ev) {
  if (global.mkLite === true) return // [MKPERF-LITE]
    var server = ev.server
    if (!server) return
    var t = server.tickCount
    // 每 5 秒把解锁等级翻译成 persistentData（女仆属性、大招冷却倍率、掉落加成）
    if (t % 100 === 0) {
      server.players.forEach(function (p) {
        try {
          progSync(p)
        } catch (err) {
          console.info('[MKPROG] 同步失败: ' + err)
        }
      })
    }
    if (!WAVE.active) return
    // 每 0.5 秒结算一次死亡（顺便记录残血，防止漏杀）
    if (t % 10 === 0) {
      try {
        reapKills(server)
      } catch (err) {
        console.info('[MKWAVE] 击杀结算失败: ' + err)
      }
    }
    if (t % 40 === 0) {
      try {
        regenTick()
      } catch (err) {}
    }
    if (t % 20 !== 0) return
    try {
      waveSecond(server)
    } catch (err) {
      console.info('[MKWAVE] tick 异常: ' + err)
    }
  })

  // ===================================================================
  // 三、命令
  // ===================================================================
  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    function pl(ctx) {
      try {
        return ctx.source.playerOrException
      } catch (err) {
        return null
      }
    }
    function intArg(ctx, name) {
      try {
        return parseInt(String(ctx.getArgument(name, Java.loadClass('java.lang.Integer'))), 10) || 0
      } catch (err) {
        return 0
      }
    }
    function strArg(ctx, name) {
      try {
        return String(ctx.getArgument(name, Java.loadClass('java.lang.String')))
      } catch (err) {
        return ''
      }
    }

    // 先试带参数版本；若这个 KubeJS 版本没暴露 Commands.argument，就退回纯 literal 版本，
    // 保证 /mkwave start（默认 10 波）永远可用。
    function registerWave(withArgs) {
      var startNode = C.literal('start').executes(function (ctx) {
        var p = pl(ctx)
        return p ? startWave(p, 10, false) : 0
      })
      if (withArgs) {
        startNode = startNode.then(
          C.argument('waves', IntArg.integer(1, 200)).executes(function (ctx) {
            var p = pl(ctx)
            if (!p) return 0
            return startWave(p, intArg(ctx, 'waves'), false)
          })
        )
      }
      var root = C.literal('mkwave')
        .executes(function (ctx) {
          var p = pl(ctx)
          return p ? statusOf(ctx.source.server, p) : 0
        })
        .then(startNode)
        .then(
          C.literal('endless').executes(function (ctx) {
            var p = pl(ctx)
            return p ? startWave(p, 0, true) : 0
          })
        )
        .then(
          C.literal('stop').executes(function (ctx) {
            var p = pl(ctx)
            if (!p) return 0
            return stopWave(ctx.source.server, p)
          })
        )
        .then(
          C.literal('status').executes(function (ctx) {
            var p = pl(ctx)
            return p ? statusOf(ctx.source.server, p) : 0
          })
        )
      event.register(root)
    }
    try {
      registerWave(true)
    } catch (err) {
      console.info('[MKWAVE] 带参数的 /mkwave 注册失败，退回无参数版本: ' + err)
      try {
        registerWave(false)
      } catch (err2) {
        console.info('[MKWAVE] /mkwave 注册失败: ' + err2)
      }
    }

    function registerProg(withArgs) {
      var root = C.literal('mkprog').executes(function (ctx) {
        var p = pl(ctx)
        if (!p) return 0
        progPanel(p)
        return 1
      })
      var up = C.literal('up')
      if (withArgs) {
        up = up.then(
          C.argument('node', StrArg.word()).executes(function (ctx) {
            var p = pl(ctx)
            if (!p) return 0
            return progUp(p, strArg(ctx, 'node'))
          })
        )
      } else {
        // 退回版：每个节点一个 literal，/mkprog up fury 照样能用
        NODE_IDS.forEach(function (id) {
          up = up.then(
            C.literal(id).executes(function (ctx) {
              var p = pl(ctx)
              return p ? progUp(p, id) : 0
            })
          )
        })
      }
      root = root.then(up)
      if (withArgs) {
        root = root.then(
          C.literal('add').then(
            C.argument('amount', IntArg.integer(1, 100000)).executes(function (ctx) {
              var p = pl(ctx)
              if (!p) return 0
              var n = intArg(ctx, 'amount')
              progAdd(p, n)
              p.tell('§a调试：咒力 +' + n + ' §7→ 现有 §e' + progPoints(p) + '§7。')
              return 1
            })
          )
        )
      } else {
        root = root.then(
          C.literal('add').executes(function (ctx) {
            var p = pl(ctx)
            if (!p) return 0
            progAdd(p, 100)
            p.tell('§a调试：咒力 +100 §7→ 现有 §e' + progPoints(p) + '§7。')
            return 1
          })
        )
      }
      root = root.then(
        C.literal('reset').executes(function (ctx) {
          var p = pl(ctx)
          if (!p) return 0
          progReset(p)
          return 1
        })
      )
      event.register(root)
    }
    try {
      registerProg(true)
    } catch (err) {
      console.info('[MKPROG] 带参数的 /mkprog 注册失败，退回字面量版本: ' + err)
      try {
        registerProg(false)
      } catch (err2) {
        console.info('[MKPROG] /mkprog 注册失败: ' + err2)
      }
    }
  })
})()
