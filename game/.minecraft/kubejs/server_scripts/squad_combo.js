// priority: 30
// 女仆小队：/mksq 指挥 · 连携 · 大招 · 倒地救援 · 羁绊战力
;(function () {
  var s = global.mkSquad,
    j = global.mkJutsu,
    fx = global.mkFX
  var A = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var Types = Java.loadClass('net.minecraft.world.damagesource.DamageTypes')
  var Living = Java.loadClass('net.minecraft.world.entity.LivingEntity')
  var Stats = Java.loadClass('cn.blockforge.touhou_little_maid_personality.emotion.MaidStatsStore')
  var maidId = 'touhou_little_maid:maid'
  var DOWNED = {}
  var names = { saint: '圣女', star: '斯塔·柏', fox: '新春纸板狐', magic: '魔法女仆' }
  var ULT = { saint: 1200, star: 1200, fox: 1000, magic: 900 }

  function clock(e) {
    return Number(e.level.getTime())
  }
  function mode(p) {
    return String(p.persistentData.getString('mkSqMode')) || 'auto'
  }
  function bondPct(m) {
    try {
      var st = Stats.get(m)
      var v = (st.loyalty + st.mood + st.closeness + st.obsession) / 4
      var mul = 1
      try {
        mul = Number(m.persistentData.getDouble('mkProgBondMul'))
        if (!mul || isNaN(mul) || mul < 1 || mul > 2) mul = 1
      } catch (err2) {
        mul = 1
      }
      return Math.max(0, Math.min(40, Math.round(v * 0.3 * mul)))
    } catch (err) {
      return 0
    }
  }
  function list(p) {
    var out = []
    Object.keys(s.roles).forEach((key) => {
      var m = s.get(p, key)
      if (m) out.push([key, m])
    })
    return out
  }
  function isSquadMaid(e) {
    if (!e || String(e.type) !== maidId) return false
    try {
      if (String(e.persistentData.getString('mkRole')) !== '') return true
    } catch (errR0) {}
    try {
      var tg = e.tags
      return (
        tg.contains('mk_role_saint') ||
        tg.contains('mk_role_star') ||
        tg.contains('mk_role_fox') ||
        tg.contains('mk_role_magic')
      )
    } catch (errR1) {}
    // safety net: any maid owned by a player is treated as a squad maid
    try {
      var ow = e.getOwner()
      if (ow && ow.isPlayer && ow.isPlayer()) return true
    } catch (errR2) {}
    return false
  }
  function MAIDNAME(e) {
    try {
      var n = names[s.roleOf(e)]
      if (n) return n
    } catch (errName) {}
    return '\u5973\u4ec6'
  }
  // legacy maids created before mkRole existed: rebuild role from the roster
  function repairRoles(p) {
    if (!p || !p.isPlayer || !p.isPlayer()) return 0
    var fixed = 0
    try {
      var r = s.roster(p)
      Object.keys(s.roles).forEach(function (key) {
        var uid = ''
        try {
          uid = String(r.getString(key))
        } catch (errUid) {}
        if (!uid) return
        var m = s.lookup(p.level, uid)
        if (!m || String(m.type) !== maidId) return
        try {
          if (String(m.persistentData.getString('mkRole')) !== key) {
            m.persistentData.putString('mkRole', key)
            m.addTag('mk_role_' + key)
            fixed++
          }
        } catch (errRep) {}
      })
    } catch (errRepair) {}
    // second pass: owned maids near the player that are missing mkRole
    try {
      var MODEL_ROLE = {
        'geckolib:winefox_saint': 'saint',
        'geckolib:sta': 'star',
        'geckolib:zhiban_new_year': 'fox',
        'geckolib:winefox_magical': 'magic'
      }
      j.area(p, p.x, p.y, p.z, 64).forEach(function (e) {
        try {
          if (String(e.type) !== maidId) return
          if (String(e.persistentData.getString('mkRole')) !== '') return
          var uu = String(e.getOwnerUUID())
          if (uu !== String(p.uuid)) return
          var model = String(e.getModelId ? e.getModelId() : '')
          var role = MODEL_ROLE[model]
          if (!role) return
          e.persistentData.putString('mkRole', role)
          e.addTag('mk_role_' + role)
          fixed++
        } catch (errScanOne) {}
      })
    } catch (errScan) {}
    return fixed
  }

  // ===== /mksq 指挥 =====
  // 返回 true 表示「小队 AI 本 tick 不要自己行动」
  function gate(e) {
    if (e.tags.contains('mk_down')) return true
    var p = e.getOwner()
    if (!p || !p.isPlayer()) return false
    var md = mode(p)
    return md === 'hold' || md === 'retreat'
  }
  function approach(m, p, gap) {
    if (m.distanceToEntity(p) <= gap + 1.5) return
    if (clock(m) % 10 !== 0) return
    m.getNavigation().moveTo(p, 1.15)
    m.getLookControl().setLookAt(p, 30, 30)
  }

  // ===== 连携：圣女领域 → 全队增伤 =====
  function link(p, end) {
    list(p).forEach(function (pair) {
      var key = pair[0],
        m = pair[1]
      if (key === 'saint') return
      m.persistentData.putLong('mkLinkEnd', end)
    })
    var p2 = p.persistentData
    if (p2.getLong('mkLinkNoticeAt') < clock(p)) {
      p2.putLong('mkLinkNoticeAt', clock(p) + 100)
      p.tell('§d连携 · 领域协同：域内女仆伤害 +40%')
    }
  }
  // 魔法女仆对「弹痕」目标的处决
  function execute(e, target, base) {
    var d = target.persistentData
    if (!d || d.getLong('mkMarkEnd') <= clock(e)) return false
    d.putLong('mkMarkEnd', 0)
    var dmg = base * 3
    var ok = j.hit(e, target, dmg, 'blade')
    if (ok) {
      fx.play(e, 'cleave', fx.center(target), e.getOwner())
      fx.dot(e.level, 'SWEEP_ATTACK', fx.center(target), 18, 0.8)
      j.area(e, target.x, target.y, target.z, 4).forEach(function (o) {
        if (o !== target && j.hostile(e, o)) j.hit(e, o, dmg * 0.35, 'cleave')
      })
      if (e.getOwner()) e.getOwner().tell('§c连携 · 处决')
    }
    return true
  }
  // 斯塔·柏的茈命中弹痕 → 引爆
  function detonate(m, p, t) {
    var d = m.persistentData
    if (!d.contains('mkOrb_purple')) return
    if (d.getLong('mkDetonated') === t) return
    var job = d.getCompound('mkOrb_purple')
    var x = job.getDouble('X'),
      y = job.getDouble('Y'),
      z = job.getDouble('Z')
    var marked = []
    j.area(m, x, y, z, 16).forEach(function (e) {
      if (j.hostile(m, e) && e.persistentData.getLong('mkMarkEnd') > t) marked.push(e)
    })
    if (!marked.length) return
    d.putLong('mkDetonated', t)
    marked.forEach(function (e) {
      e.persistentData.putLong('mkMarkEnd', 0)
      j.hit(m, e, 60, 'ranged')
      fx.dot(m.level, 'ELECTRIC_SPARK', fx.center(e), 24, 1.2)
      fx.dot(m.level, 'EXPLOSION', fx.center(e), 2, 0.6)
    })
    if (p) p.tell('§5连携 · 茈引爆弹痕')
  }

  // ===== 大招 =====
  function ultSaint(m, p) {
    m.persistentData.putInt('mkEnergy', 240)
    var ok = j.domain(m)
    if (ok) {
      j.area(m, m.x, m.y, m.z, 16).forEach(function (e) {
        if (j.hostile(m, e)) j.hit(m, e, 30, 'domain')
      })
      if (p) p.tell('§d大招 · 无量空处')
    }
    return ok
  }
  function ultStar(m, p) {
    var t = j.nearest(m, 40, true)
    var dx = t ? t.x - m.x : p.lookAngle.x
    var dz = t ? t.z - m.z : p.lookAngle.z
    var n = Math.sqrt(dx * dx + dz * dz) || 1
    dx /= n
    dz /= n
    var hits = 0
    j.area(m, m.x, m.y, m.z, 26).forEach(function (e) {
      if (!j.hostile(m, e)) return
      var ex = e.x - m.x,
        ez = e.z - m.z
      var dist = Math.sqrt(ex * ex + ez * ez) || 1
      if ((ex * dx + ez * dz) / dist < 0.55) return
      if (j.hit(m, e, 120, 'ranged')) hits++
      fx.dot(m.level, 'DRAGON_BREATH', fx.center(e), 8, 0.5)
    })
    for (var i = 1; i <= 24; i++)
      fx.dot(m.level, 'SOUL_FIRE_FLAME', [m.x + dx * i, m.eyeY, m.z + dz * i], 2, 0.3)
    if (hits && p) p.tell('§b大招 · 茈·开（命中 ' + hits + ' 个目标）')
    return hits
  }
  function ultFox(m, p) {
    m.persistentData.putLong('mkBarrageEnd', clock(m) + 60)
    m.persistentData.putLong('mkBarrageAt', clock(m))
    if (p) p.tell('§6大招 · 弹幕覆盖')
    return true
  }
  function ultMagic(m, p) {
    var t = j.nearest(m, 12, true)
    if (!t) return false
    var spot = s.safeSpot(m, t, 2)
    if (spot) m.teleportTo(spot[0], spot[1], spot[2])
    var base = m.getAttributeValue(A.ATTACK_DAMAGE) * 8
    if (t.persistentData.getLong('mkMarkEnd') > clock(m)) {
      t.persistentData.putLong('mkMarkEnd', 0)
      base *= 2
    }
    fx.play(m, 'cleave', fx.center(t), p)
    m.swing('main_hand')
    j.hit(m, t, base, 'blade')
    if (p) p.tell('§b大招 · 居合·断潮')
    return true
  }
  // ===== 单个女仆：大招 / 技能（给快捷键用） =====
  function label(key) {
    return names[key] || key
  }
  function maidOf(p, key) {
    try {
      return s.get(p, key)
    } catch (err) {
      return null
    }
  }
  function ultCdMul(p) {
    var mul = 1
    try {
      mul = Number(p.persistentData.getDouble('mkUltMul'))
    } catch (err) {
      mul = 1
    }
    if (!mul || isNaN(mul) || mul < 0.4 || mul > 1) return 1
    return mul
  }
  function miss(key, p, range) {
    p.tell('§7' + label(key) + '：' + range + '没有目标。')
    return 0
  }
  function castUlt(key, p) {
    var m = maidOf(p, key)
    if (!m) {
      p.tell('§7' + label(key) + '不在身边。')
      return 0
    }
    var d = m.persistentData,
      t = clock(m)
    if (d.getLong('mkUltAt') > t) {
      p.tell('§7' + label(key) + ' 大招冷却中：还剩 ' + Math.ceil((d.getLong('mkUltAt') - t) / 20) + ' 秒。')
      return 0
    }
    if (d.getLong('mkDownEnd') > t || m.tags.contains('mk_down')) {
      p.tell('§7' + label(key) + ' 正在倒地，先用 Shift 靠近救她。')
      return 0
    }
    var ok = false
    if (key === 'saint') ok = ultSaint(m, p)
    else if (key === 'star') ok = ultStar(m, p) > 0
    else if (key === 'fox') ok = ultFox(m, p)
    else if (key === 'magic') ok = ultMagic(m, p)
    if (!ok) {
      var why =
        key === 'saint'
          ? '没有 boss，且 14 格内敌人不足 5 个'
          : key === 'star'
            ? '前方 26 格扇形内没有目标'
            : key === 'magic'
              ? '12 格内没有目标'
              : '未知原因'
      p.tell('§e' + label(key) + ' 大招没有生效：' + why + '。')
      return 0
    }
    d.putLong('mkUltAt', t + Math.round(ULT[key] * ultCdMul(p)))
    return 1
  }
  function castSkill(key, p) {
    var m = maidOf(p, key)
    if (!m) {
      p.tell('§7' + label(key) + '不在身边。')
      return 0
    }
    var d = m.persistentData,
      t = clock(m)
    if (d.getLong('mkSkillAt') > t) {
      p.tell('§7' + label(key) + ' 技能冷却中：还剩 ' + Math.ceil((d.getLong('mkSkillAt') - t) / 20) + ' 秒。')
      return 0
    }
    if (d.getLong('mkDownEnd') > t || m.tags.contains('mk_down')) {
      p.tell('§7' + label(key) + ' 正在倒地。')
      return 0
    }
    d.putLong('mkSkillAt', t + 30)
    if (key === 'saint') {
      var a = j.nearest(m, 36, false)
      if (!a) return miss(key, p, '36 格内')
      var dmgS = m.getAttributeValue(A.ATTACK_DAMAGE) * 6
      fx.dot(m.level, 'SWEEP_ATTACK', fx.center(a), 5, 0.4)
      m.swing('main_hand')
      j.hit(m, a, dmgS, 'ranged')
      p.tell('§d圣女 · 解　目标 ' + a.getDisplayName().getString())
      return 1
    }
    if (key === 'star') {
      var b = j.nearest(m, 40, false)
      if (!b) return miss(key, p, '40 格内')
      m.swing('main_hand')
      j.hit(m, b, 40, 'ranged')
      j.area(m, b.x, b.y, b.z, 4).forEach(function (e) {
        if (e !== b && j.hostile(m, e)) j.hit(m, e, 15, 'ranged')
      })
      fx.dot(m.level, 'ELECTRIC_SPARK', fx.center(b), 14, 0.6)
      p.tell('§b斯塔·柏 · 苍赫连击　目标 ' + b.getDisplayName().getString())
      return 1
    }
    if (key === 'fox') {
      d.putLong('mkBarrageEnd', t + 24)
      d.putLong('mkBarrageAt', t)
      p.tell('§6纸板狐 · 压制射击（1.2 秒）')
      return 1
    }
    var c = j.nearest(m, 12, false)
    if (!c) return miss(key, p, '12 格内')
    var spot = s.safeSpot(m, c, 2)
    if (spot) m.teleportTo(spot[0], spot[1], spot[2])
    var base = m.getAttributeValue(A.ATTACK_DAMAGE) * 3
    fx.play(m, 'cleave', fx.center(c), p)
    m.swing('main_hand')
    j.hit(m, c, base, 'blade')
    p.tell('§b魔法女仆 · 居合突　目标 ' + c.getDisplayName().getString())
    return 1
  }

  function burst(p) {
    var fired = 0
    list(p).forEach(function (pair) {
      var key = pair[0],
        m = pair[1],
        d = m.persistentData,
        t = clock(m)
      if (d.getLong('mkUltAt') > t) return
      var ok = false
      if (key === 'saint') ok = ultSaint(m, p)
      else if (key === 'star') ok = ultStar(m, p) > 0
      else if (key === 'fox') ok = ultFox(m, p)
      else if (key === 'magic') ok = ultMagic(m, p)
      if (ok) {
        d.putLong('mkUltAt', t + Math.round(ULT[key] * ultCdMul(p)))
        fired++
      }
    })
    p.tell(fired ? '§a小队开火：' + fired + ' 名队员释放了大招。' : '§7没有可用的大招（冷却中或不在身边）。')
    return fired
  }
  function barrage(m, t) {
    var d = m.persistentData
    if (d.getLong('mkBarrageAt') > t) return
    d.putLong('mkBarrageAt', t + 2)
    var targets = j.area(m, m.x, m.y, m.z, 14).filter(function (e) {
      return j.hostile(m, e)
    })
    if (!targets.length) return
    m.swing('main_hand')
    for (var i = 0; i < Math.min(3, targets.length); i++) {
      j.hit(m, targets[i], m.getAttributeValue(A.ATTACK_DAMAGE), 'ranged')
      fx.dot(m.level, 'END_ROD', fx.center(targets[i]), 3, 0.2)
    }
  }

  // ===== 倒地与救援 =====
  function downed(m, p) {
    var d = m.persistentData,
      t = clock(m)
    var v = m.getDeltaMovement()
    m.setDeltaMovement(0, Math.max(-0.2, v.y), 0)
    try {
      var sneaking = false
      try {
        sneaking = p.isShiftKeyDown() || p.isCrouching()
      } catch (err) {
        sneaking = p.isShiftKeyDown()
      }
      if (sneaking && p.distanceToEntity(m) <= 6) d.putInt('mkRevive', d.getInt('mkRevive') + 5)
    } catch (err) {}
    if (d.getInt('mkRevive') >= 100 || t >= d.getLong('mkDownEnd')) revive(m, p)
  }
  function revive(m, p) {
    var d = m.persistentData
    try {
      m.removeEffect(MobEffects.MOVEMENT_SLOWDOWN)
      m.removeEffect(MobEffects.WEAKNESS)
      m.removeEffect(MobEffects.DIG_SLOWDOWN)
    } catch (errEff2) {}
    m.removeTag('mk_down')
    try {
      delete DOWNED[String(m.uuid)]
    } catch (errUnreg) {}
    try {
      m.setNoAi(false)
    } catch (err) {}
    m.setHealth(Math.max(m.health, m.maxHealth * 0.5))
    d.putInt('mkRevive', 0)
    d.putLong('mkDownEnd', 0)
    fx.play(m, 'phase', null, p)
    if (p) p.tell('§a' + MAIDNAME(m) + ' 重新站起来了。')
  }
  var MobEffects = Java.loadClass('net.minecraft.world.effect.MobEffects')
  var MobEffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')

  function down(e) {
    if (e.tags.contains('mk_down')) {
      try {
        e.setNoAi(false)
      } catch (errAi0) {}
      return false
    }
    var d = e.persistentData,
      t = clock(e)
    e.setHealth(1)
    e.addTag('mk_down')
    d.putLong('mkDownEnd', t + 600)
    d.putInt('mkRevive', 0)
    try {
      DOWNED[String(e.uuid)] = e
    } catch (errReg) {}
    try {
      e.setNoAi(false)
    } catch (errAi) {}
    try {
      e.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SLOWDOWN, 620, 3, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.WEAKNESS, 620, 2, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.DIG_SLOWDOWN, 620, 2, false, false, true))
    } catch (errEff) {}
    var p = e.getOwner()
    fx.play(e, 'ward', null, p)
    if (p) p.tell('\u00a7c' + MAIDNAME(e) + ' is badly hurt! Hold Shift near her 5s to revive (auto recover in 30s).')
    return true
  }
  function death(ev) {
    var e = ev.entity
    if (!isSquadMaid(e) || e.tags.contains('mk_down')) return false
    var src = ev.source
    if (src.is(Types.GENERIC_KILL) || src.is(Types.FELL_OUT_OF_WORLD)) return false
    ev.setCanceled(true)
    return down(e)
  }
  function hurt(ev) {
    var e = ev.entity
    if (e.tags.contains('mk_down')) {
      ev.setAmount(0)
      return
    }
    var role = s.roleOf(e)
    if (role || isSquadMaid(e)) {
      var pct = e.persistentData.getInt('mkBondPct')
      if (pct > 0) ev.setAmount(ev.amount * (1 - pct / 200))
      // 致命伤直接转倒地：不依赖 LivingDeathEvent 是否被取消（其它模组可能插手）
      if (!e.tags.contains('mk_down') && e.health - ev.amount <= 1) {
        ev.setAmount(0)
        down(e)
      }
      return
    }
    if (!e.isPlayer()) return
    var p = e,
      amount = ev.amount
    if (p.health - amount > 0) return
    if (p.persistentData.getLong('mkGuardAt') > clock(p)) return
    var squad = list(p)
    for (var i = 0; i < squad.length; i++) {
      var key = squad[i][0],
        m = squad[i][1]
      if (bondPct(m) < 27 || m.distanceToEntity(p) > 12) continue
      if (m.persistentData.getLong('mkGuardAt') > clock(m)) continue
      m.persistentData.putLong('mkGuardAt', clock(m) + 6000)
      p.persistentData.putLong('mkGuardAt', clock(p) + 6000)
      ev.setAmount(0)
      m.setHealth(Math.max(1, m.health - Math.max(1, amount * 0.5)))
      fx.play(m, 'ward', null, p)
      p.tell('§6绝对守护 · ' + names[key] + ' 替你挡下了这一击。')
      return
    }
  }

  function keyHelp(p) {
    p.tell('§b女仆小队快捷键（右侧小键盘）')
    p.tell('§7大招：KP1 圣女 · KP2 斯塔 · KP3 狐狸 · KP4 魔法')
    p.tell('§7技能：Shift + 上面四个键（KP1~KP4）')
    p.tell('§7指挥：KP5 集火 · KP6 全队合击 · KP7 停手 · KP8 自动 · KP9 护卫 · KP0 撤退')
    p.tell('§7面板：KP小数点（.）')
    return 1
  }
  function status(p) {
    var md = mode(p)
    var label = { auto: '自动', hold: '停手', push: '推进', focus: '集火', guard: '护卫', retreat: '撤退' }
    p.tell('§b小队指令：' + (label[md] || md))
    var focusId = String(p.persistentData.getString('mkSqFocus'))
    if (focusId) {
      var f = s.lookup(p.level, focusId)
      if (f) p.tell('§7集火目标：' + f.getDisplayName().getString())
    }
    var t = clock(p)
    list(p).forEach(function (pair) {
      var key = pair[0],
        m = pair[1],
        d = m.persistentData
      var cd = Math.max(0, Math.ceil((d.getLong('mkUltAt') - t) / 20))
      var scd = Math.max(0, Math.ceil((d.getLong('mkSkillAt') - t) / 20))
      p.tell(
        '§7' +
          names[key] +
          ' · ' +
          Math.ceil(m.health) +
          '/' +
          Math.ceil(m.maxHealth) +
          ' HP · 羁绊' +
          bondPct(m) +
          '% · 大招' +
          (cd > 0 ? '冷却 ' + cd + 's' : '§a就绪') +
          ' · 技能' +
          (scd > 0 ? '冷却 ' + scd + 's' : '§a就绪') +
          (m.tags.contains('mk_down') ? ' §c倒地' : '')
      )
    })
  }
  function focusTarget(p) {
    var best = null,
      bestDot = 0.72
    j.area(p, p.x, p.y, p.z, 40).forEach(function (e) {
      if (!(e instanceof Living) || e.isPlayer() || String(e.type) === maidId) return
      var dx = e.x - p.x,
        dy = e.y + 1 - p.eyeY,
        dz = e.z - p.z
      var dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1
      var dot = (dx * p.lookAngle.x + dy * p.lookAngle.y + dz * p.lookAngle.z) / dist
      if (dot > bestDot) {
        bestDot = dot
        best = e
      }
    })
    return best
  }

  global.mkSq = {
    gate: gate,
    execute: execute,
    burst: burst,
    status: status,
    bondPct: bondPct,
    castUlt: castUlt,
    castSkill: castSkill,
    ultCdMul: ultCdMul,
    label: label
  }

  function nearestPlayerTo(m) {
    var best = null,
      bd = 1e9
    try {
      m.level.players.forEach(function (q) {
        var dd = q.distanceToEntity(m)
        if (dd < bd) {
          bd = dd
          best = q
        }
      })
    } catch (errNp) {}
    return best
  }

  ServerEvents.tick(function (ev) {
    var server = ev.server
    if (!server || server.tickCount % 5 !== 0) return
    // 兜底：所有登记过的倒地女仆，不管她是否还在小队名单里，都要走计时/救援
    try {
      Object.keys(DOWNED).forEach(function (uid) {
        var m = DOWNED[uid]
        if (!m) {
          delete DOWNED[uid]
          return
        }
        if (!m.tags.contains('mk_down')) {
          delete DOWNED[uid]
          return
        }
        var p = m.getOwner()
        if (!p || !p.isPlayer || !p.isPlayer()) p = nearestPlayerTo(m)
        downed(m, p)
      })
    } catch (errSweep) {
      console.error('[MKSQ] sweep error: ' + errSweep)
    }
    // 兼容旧版本留下的倒地（服务器重启后登记表是空的）：玩家附近 32 格内补登记
    if (server.tickCount % 40 === 0) {
      try {
        server.players.forEach(function (p) {
          j.area(p, p.x, p.y, p.z, 32).forEach(function (e) {
            if (String(e.type) !== maidId) return
            if (!e.tags.contains('mk_down')) return
            var uid = String(e.uuid)
            if (DOWNED[uid]) return
            DOWNED[uid] = e
            try {
              e.setNoAi(false)
            } catch (errAi2) {}
            p.tell('§7[小队] 发现一名旧的倒地女仆，已接管救援。')
          })
          try {
            var fixedRoles = repairRoles(p)
            if (fixedRoles > 0) p.tell('\u00a77[\u5c0f\u961f] \u5df2\u4fee\u6b63 ' + fixedRoles + ' \u540d\u5973\u4ec6\u7684\u767b\u8bb0\u8eab\u4efd')
          } catch (errRepair2) {}
        })
      } catch (errAdopt) {}
    }
    server.players.forEach(function (p) {
      var md = mode(p)
      var domainEnd = 0
      list(p).forEach(function (pair) {
        var key = pair[0],
          m = pair[1],
          d = m.persistentData,
          t = clock(m)
        if (d.getLong('mkDomainEnd') > t) domainEnd = Math.max(domainEnd, d.getLong('mkDomainEnd'))
        if (m.tags.contains('mk_down')) {
          downed(m, p)
          return
        }
        if (t % 60 < 5) d.putInt('mkBondPct', bondPct(m))
        if (md === 'guard' || md === 'retreat') approach(m, p, md === 'retreat' ? 2 : 3)
        if (key === 'star') detonate(m, p, t)
        if (d.getLong('mkBarrageEnd') > t) barrage(m, t)
      })
      if (domainEnd > 0) link(p, domainEnd)
    })
  })

  ServerEvents.commandRegistry(function (event) {
    var L = event.commands.literal

    // 任何命令里的异常都打印出来，而不是让 MC 只显示「试图执行该命令时出现意外错误」
    function guard(tag, fn) {
      return function (c) {
        try {
          return fn(c)
        } catch (err) {
          try {
            var p = c.source.player
            if (p) p.tell('§c[MKSQ] ' + tag + ' 出错：' + err)
          } catch (e0) {}
          console.error('[MKSQ] ' + tag + ' 出错: ' + err + ' | ' + (err && err.stack ? err.stack : ''))
          return 0
        }
      }
    }

    function setMode(c, md, text) {
      var p = c.source.playerOrException
      p.persistentData.putString('mkSqMode', md)
      if (md !== 'focus') p.persistentData.putString('mkSqFocus', '')
      p.tell('§b小队指令：' + text)
      return 1
    }

    var node = L('mksq')
      .executes(
        guard('status', function (c) {
          status(c.source.playerOrException)
          return 1
        })
      )
      .then(L('keys').executes(guard('keys', function (c) { return keyHelp(c.source.playerOrException) })))
      .then(L('auto').executes(guard('auto', function (c) { return setMode(c, 'auto', '自动战斗') })))
      .then(L('hold').executes(guard('hold', function (c) { return setMode(c, 'hold', '全员停手') })))
      .then(L('push').executes(guard('push', function (c) { return setMode(c, 'push', '推进（扩大索敌）') })))
      .then(L('guard').executes(guard('guard', function (c) { return setMode(c, 'guard', '护卫（贴身）') })))
      .then(L('retreat').executes(guard('retreat', function (c) { return setMode(c, 'retreat', '撤退（回身边停手）') })))
      .then(
        L('burst').executes(
          guard('burst', function (c) {
            var n = burst(c.source.playerOrException)
            return n > 0 ? 1 : 0
          })
        )
      )
      .then(
        L('focus').executes(
          guard('focus', function (c) {
            var p = c.source.playerOrException
            var t = focusTarget(p)
            if (!t) {
              p.tell('§e没有瞄准到目标：把准星对准 40 格内的敌人再输入 /mksq focus。')
              return 0
            }
            p.persistentData.putString('mkSqMode', 'focus')
            p.persistentData.putString('mkSqFocus', String(t.uuid))
            p.tell('§b小队指令：集火 ' + t.getDisplayName().getString())
            return 1
          })
        )
      )

    var ultNode = L('ult')
    var skillNode = L('skill')
    ;['saint', 'star', 'fox', 'magic'].forEach(function (key) {
      ultNode.then(
        L(key).executes(
          guard('ult ' + key, function (c) {
            return castUlt(key, c.source.playerOrException)
          })
        )
      )
      skillNode.then(
        L(key).executes(
          guard('skill ' + key, function (c) {
            return castSkill(key, c.source.playerOrException)
          })
        )
      )
    })
    ultNode.then(
      L('all').executes(
        guard('ult all', function (c) {
          return burst(c.source.playerOrException) > 0 ? 1 : 0
        })
      )
    )
    skillNode.then(
      L('all').executes(
        guard('skill all', function (c) {
          var p = c.source.playerOrException
          var n = 0
          ;['saint', 'star', 'fox', 'magic'].forEach(function (key) {
            if (castSkill(key, p)) n++
          })
          if (!n) p.tell('§7全队技能都没放出来（冷却/不在身边/没目标）。')
          return n
        })
      )
    )
    node.then(ultNode)
    node.then(skillNode)
    event.register(node)

  // ===== /mkdiag : ASCII 诊断，用来确认真实 entity id 与倒地状态 =====
  event.register(
    event.commands.literal('mkdiag').executes(function (ctx) {
      try {
        var p = ctx.source.playerOrException
        p.tell('\u00a77[hooks] ' + (global.mkComboHooks ? 'registered' : 'MISSING'))
        p.tell('\u00a77[downed registry] ' + Object.keys(DOWNED).length)
        var box = p.boundingBox.inflate(32)
        var raw = p.level.getEntitiesWithin(box)
        p.tell('\u00a77[entities within 32] ' + (raw ? raw.length : 'null'))
        var hist = {}
        var maids = []
        for (var i = 0; i < (raw ? raw.length : 0); i++) {
          var e = raw[i]
          var k = String(e.type)
          hist[k] = (hist[k] || 0) + 1
          if (k === maidId) maids.push(e)
        }
        var keys = Object.keys(hist).sort(function (a, b) {
          return hist[b] - hist[a]
        })
        p.tell(
          '\u00a77[types] ' +
            keys
              .slice(0, 10)
              .map(function (k) {
                return k + ' x' + hist[k]
              })
              .join(', ')
        )
        p.tell('\u00a77[maid-like] ' + maids.length + '  (maidId const = ' + maidId + ')')
        for (var n = 0; n < Math.min(6, maids.length); n++) {
          var m = maids[n]
          var d = m.persistentData
          var own = null
          try {
            own = m.getOwner()
          } catch (errOwn) {}
          p.tell(
            '\u00a7e' +
              String(m.type) +
              ' hp=' +
              Math.round(m.health) +
              '/' +
              Math.round(m.maxHealth) +
              ' down=' +
              (m.tags.contains('mk_down') ? 'YES' : 'no') +
              ' noAi=' +
              (function () {
                try {
                  return m.isNoAi() ? 'on' : 'off'
                } catch (eAi) {
                  return '?'
                }
              })() +
              ' rescue=' +
              d.getInt('mkRevive') +
              ' left=' +
              Math.max(0, Math.round((d.getLong('mkDownEnd') - clock(m)) / 20)) +
              's owner=' +
              (own ? String(own.name) : 'null') +
              ' role=' +
              String(d.getString('mkRole'))
          )
        }
      } catch (errDiag) {
        console.error('[MKSQ] mkdiag error: ' + errDiag)
      }
      return 1
    })
  )


  event.register(
    event.commands.literal('mkcombo').executes(function (ctx) {
      try {
        var p = ctx.source.playerOrException
        p.tell('§7===== 小队诊断 =====')
        p.tell('§7comboHooks: ' + (global.mkComboHooks ? 'registered' : 'MISSING'))
        p.tell('§7倒地登记表: ' + Object.keys(DOWNED).length + ' 个')
        var md = 0
        var area = j.area(p, p.x, p.y, p.z, 32)
        area.forEach(function (e) {
          if (String(e.type) !== maidId) return
          md++
          var d = e.persistentData
          p.tell(
            '§e- ' +
              e.uuid +
              ' §7hp=' +
              Math.round(e.health) +
              '/' +
              Math.round(e.maxHealth) +
              ' 倒地=' +
              (e.tags.contains('mk_down') ? 'YES' : 'no') +
              ' 救援=' +
              d.getInt('mkRevive') +
              '/100 余下=' +
              Math.max(0, Math.round((d.getLong('mkDownEnd') - clock(e)) / 20)) +
              's AI=' +
              (e.isNoAi ? (e.isNoAi() ? 'off' : 'on') : '?')
          )
        })
        p.tell('§732 格内女仆数: ' + md)
      } catch (errCmd) {
        console.error('[MKSQ] mkcombo error: ' + errCmd)
      }
      return 1
    })
  )
  })

  global.mkComboHooks = { hurt: hurt, death: death }
})()
