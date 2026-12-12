// priority: 80
// The roster belongs to the world and the owner's UUID. An unloaded slot stays occupied.
;(function () {
  var Slots = Java.loadClass('net.minecraft.world.entity.EquipmentSlot')
  var A = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var Pos = Java.loadClass('net.minecraft.core.BlockPos')
  var Dir = Java.loadClass('net.minecraft.core.Direction')
  var UUID = Java.loadClass('java.util.UUID')
  var Tasks = Java.loadClass('com.github.tartaricacid.touhoulittlemaid.entity.task.TaskManager')
  var Stats = Java.loadClass('cn.blockforge.touhou_little_maid_personality.emotion.MaidStatsStore')
  var Ench = Java.loadClass('net.minecraft.world.item.enchantment.Enchantments')
  // 数值基准（平衡版）：以「一名穿满下界合金、拿附魔武器的毕业玩家」为上限，
  // 女仆≈玩家的 1.5~2 倍耐久、攻击与玩家同级，靠机制（枪械/法术/饰品）取胜而不是靠面板碾压。
  // 玩家参考值：生命 20、基础攻 1+武器≈11~13、护甲 20、韧性 12、移速 0.1。
  // 女仆的护甲/韧性不再直接写到属性上，而是靠身上那套下界合金装备本身提供，避免叠成「30 点满甲+12 韧性」。
  var roles = {
    // 圣女：辅助/法杖位，血厚一点但输出很低
    saint: { name: '圣女', model: 'geckolib:winefox_saint', hp: 36, atk: 3, speed: 0.28, armor: 0, tough: 0, kb: 0.35, task: 'idle' },
    // 斯塔·柏：枪手，血量偏低，主要靠枪
    star: { name: '斯塔·柏', model: 'geckolib:sta', hp: 30, atk: 2, speed: 0.3, armor: 0, tough: 0, kb: 0.3, task: 'gun_attack' },
    // 纸板狐：枪手，更脆更快
    fox: {
      name: '新春纸板狐',
      model: 'geckolib:zhiban_new_year',
      hp: 28,
      atk: 2,
      speed: 0.31,
      armor: 0,
      tough: 0,
      kb: 0.3,
      task: 'gun_attack'
    },
    // 魔法女仆：近战位，唯一有像样平A的，压到与毕业玩家同档
    magic: {
      name: '魔法女仆',
      model: 'geckolib:winefox_magical',
      hp: 40,
      atk: 3,
      speed: 0.33,
      armor: 0,
      tough: 0,
      kb: 0.35,
      task: 'attack'
    }
  }
  var maidId = 'touhou_little_maid:maid'
  function roster(p) {
    var data = p.server.persistentData
    var key = 'mkRoster_' + p.uuid
    if (!data.contains(key)) data.put(key, NBT.compoundTag())
    return data.getCompound(key)
  }
  function roleOf(e) {
    return e ? String(e.persistentData.getString('mkRole')) : ''
  }
  function ownerOf(e) {
    return e && String(e.type) === maidId ? String(e.getOwnerUUID()) : ''
  }
  function lookup(level, id) {
    return id ? level.getEntity(UUID.fromString(String(id))) : null
  }
  function get(p, role) {
    var e = lookup(p.level, roster(p).getString(role))
    return e && e.isAlive() && ownerOf(e) === String(p.uuid) && roleOf(e) === role ? e : null
  }
  function maxBond(m) {
    m.setFavorability(384)
    var stats = Stats.get(m)
    stats.applyPreset(100, 100, 0, 100, 100, 0)
    stats.favorability = m.getFavorability()
    Stats.save(m, stats)
  }
  function attachment(id) {
    var item = NBT.compoundTag()
    item.putString('id', 'tacz:attachment')
    item.putByte('Count', 1)
    var tag = NBT.compoundTag()
    tag.putString('AttachmentId', 'lradd:' + id)
    item.put('tag', tag)
    return item
  }
  function rifle() {
    var tag = NBT.compoundTag()
    tag.putString('GunId', 'lradd:qbz191_em')
    tag.putString('GunFireMode', 'AUTO')
    tag.putInt('GunCurrentAmmoCount', 30)
    tag.putBoolean('HasBulletInBarrel', true)
    tag.put('AttachmentMUZZLE', attachment('muzzle_s_c784'))
    tag.put('AttachmentSCOPE', attachment('scope_re'))
    tag.put('AttachmentGRIP', attachment('grip_cqr_g2'))
    return Item.of('tacz:modern_kinetic_gun', tag)
  }
  function equip(m, key) {
    if (key === 'star' || key === 'fox') {
      m.setItemSlot(Slots.MAINHAND, rifle())
      m.getAvailableInv(false).insertItem(0, Item.of('tacz:ammo', 64, { AmmoId: 'tacz:58x42' }), false)
    } else if (key === 'saint') {
      // 换成 EpicFight 大剑：ef_tlm 会接住 BroadBlade 动作，近战才有挥砍动画
      m.setItemSlot(
        Slots.MAINHAND,
        Item.of('epicfight:netherite_greatsword', {
          Unbreakable: true,
          display: { Name: '{"text":"咒具·无量空处","color":"light_purple","italic":false}' },
          Enchantments: [{ id: 'minecraft:sharpness', lvl: 3 }]
        })
      )
    } else {
      m.setItemSlot(
        Slots.MAINHAND,
        Item.of('epicfight:netherite_tachi', {
          Unbreakable: true,
          display: { Name: '{"text":"神器太刀·断潮","color":"gold","italic":false}' },
          Enchantments: [{ id: 'minecraft:sharpness', lvl: 2 }]
        })
      )
    }
  }
  // 旧版 /mkarmy 给过永久无限时间的满级增益（抗性 V = 免伤），这里统一清掉，只清我们自己发的那批。
  var LEGACY_EFFECTS = ['regeneration', 'resistance', 'absorption', 'health_boost', 'strength', 'speed']
  function stripLegacy(m) {
    LEGACY_EFFECTS.forEach((id) => {
      var effect = m.getEffect('minecraft:' + id)
      if (effect && effect.isInfiniteDuration() && effect.getAmplifier() >= 4) m.removeEffect('minecraft:' + id)
    })
  }
  function safeSpot(e, near, radius, offset) {
    var level = near.level
    var dxz = [
      [1, 1],
      [-1, 1],
      [1, -1],
      [-1, -1],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0, 0]
    ]
    for (var r = radius; r >= 1; r--) {
      for (var j = 0; j < dxz.length; j++) {
        var dir = dxz[(j + (offset || 0)) % dxz.length]
        var x = Math.floor(near.x) + dir[0] * r + 0.5,
          z = Math.floor(near.z) + dir[1] * r + 0.5
        for (var h = 0; h < 5; h++) {
          var y = Math.floor(near.y) + [0, 1, -1, 2, -2][h],
            block = Pos.containing(x, y - 1, z)
          var box = e.boundingBox.move(x - e.x, y - e.y, z - e.z)
          if (
            level.getBlockState(block).isFaceSturdy(level, block, Dir.UP) &&
            level.noCollision(e, box) &&
            !level.containsAnyLiquid(box) &&
            level.getWorldBorder().isWithinBounds(x, z)
          )
            return [x, y, z]
        }
      }
    }
    return null
  }
  function setup(m, key, fresh) {
    var r = roles[key],
      d = m.persistentData
    m.setCustomName(Text.of(r.name))
    m.setModelId(r.model)
    m.setPersistenceRequired()
    m.addTag('mk_' + key)
    m.addTag('mk_role_' + key)
    d.putString('mkRole', key)
    stripLegacy(m)
    m.getAttribute(A.MAX_HEALTH).setBaseValue(r.hp)
    m.getAttribute(A.ATTACK_DAMAGE).setBaseValue(r.atk)
    m.getAttribute(A.MOVEMENT_SPEED).setBaseValue(r.speed)
    m.getAttribute(A.ARMOR).setBaseValue(r.armor || 0)
    m.getAttribute(A.ARMOR_TOUGHNESS).setBaseValue(r.tough || 0)
    m.getAttribute(A.KNOCKBACK_RESISTANCE).setBaseValue(r.kb || 0)
    // 装备提供的护甲是「加算修正」，属性基准置 0 后总护甲就是这身下界合金本身的 20 点，
    // 不再出现「属性 24 + 装备 20」叠到上限、还有 12 韧性免伤的怪物。
    m.setHealth(Math.min(m.health, r.hp))
    m.setTask(Tasks.findTask('touhou_little_maid:' + r.task).orElseThrow())
    d.putInt('mkEnergy', key === 'saint' ? 120 : key === 'star' ? 240 : 0)
    if (fresh) {
      equip(m, key)
      ;['HEAD', 'CHEST', 'LEGS', 'FEET'].forEach((slot, i) =>
        m.setItemSlot(
          Slots[slot],
          Item.of('minecraft:netherite_' + ['helmet', 'chestplate', 'leggings', 'boots'][i])
        )
      )
    } else {
      // Preserve player loadouts. Apply the new preset only to unmodified starter items.
      var hand = m.getMainHandItem(),
        nbt = hand.nbt
      var basicSword =
        String(hand.id) === 'minecraft:netherite_sword' &&
        (!nbt || (nbt.size() === 1 && nbt.contains('Damage') && hand.damageValue === 0))
      var gun =
        String(hand.id) === 'tacz:modern_kinetic_gun' &&
        nbt &&
        String(nbt.getString('GunId')) === 'lradd:qbz191_em'
      var stockGun = false
      if (gun) {
        var extras = nbt.copy()
        ;['GunId', 'GunCurrentAmmoCount', 'HasBulletInBarrel', 'GunFireMode'].forEach(k => extras.remove(k))
        stockGun = extras.isEmpty()
      }
      // 旧版发的那把「神器太刀·断潮」是锋利 5，这次统一换回锋利 2（玩家自己换的武器不动）。
      var starterTachi =
        String(hand.id) === 'epicfight:netherite_tachi' &&
        hand.getHoverName().getString().indexOf('断潮') >= 0 &&
        hand.getEnchantmentLevel(Ench.SHARPNESS) > 2
      if (
        hand.isEmpty() ||
        starterTachi ||
        ((key === 'saint' || key === 'magic') && basicSword) ||
        ((key === 'star' || key === 'fox') && stockGun)
      )
        equip(m, key)
    }
    maxBond(m)
    m.setHealth(m.getMaxHealth())
  }
  function ensure(p) {
    var record = roster(p)
    var made = 0
    Object.keys(roles).forEach(key => {
      if (record.contains(key)) return
      // Adopt the previous script's owned and tagged maid, including other loaded dimensions.
      var old = null
      p.server.getAllLevels().forEach(level => {
        if (old) return
        for (var e of level.getAllEntities()) {
          if (
            String(e.type) === maidId &&
            e.tags.contains('mk_role_' + key) &&
            ownerOf(e) === String(p.uuid) &&
            e.isAlive()
          ) {
            old = e
            break
          }
        }
      })
      var m = old || p.level.createEntity(maidId)
      if (!old) {
        var spot = safeSpot(m, p, 2, Object.keys(roles).indexOf(key))
        if (!spot) {
          p.tell('§e周围没有可站立的空地。到平地使用 /mkarmy 补齐空位。')
          return
        }
        m.setPos(spot[0], spot[1], spot[2])
        m.tame(p)
      }
      setup(m, key, !old)
      if (!old && !p.level.addFreshEntity(m)) return
      // Spawn listeners can apply native personality defaults. Set bond after insertion as well.
      maxBond(m)
      record.putString(key, String(m.uuid))
      global.mkEquipBaubles(m)
      made++
    })
    if (made) p.tell('§b已签约 ' + made + ' 名队员。用 /mkcheck 检查装备与羁绊，/mkstatus 查看任务。')
    return Object.keys(roles).every(key => record.contains(key))
  }
  function inspect(p) {
    if (Object.keys(roles).every(key => get(p, key))) global.mkQuestMark(p, 'rollcall')
    Object.keys(roles).forEach(key => {
      var m = get(p, key)
      if (!m) {
        p.tell(roles[key].name + ' · ' + (roster(p).contains(key) ? '离队、倒下或区块未加载' : '尚未签约'))
        return
      }
      var s = Stats.get(m)
      p.tell(
        roles[key].name +
          ' · ' +
          Math.ceil(m.health) +
          '/' +
          Math.ceil(m.maxHealth) +
          ' HP · ' +
          m.getMainHandItem().getHoverName().getString() +
          ' · 好感 ' +
          m.getFavorability() +
          ' · 忠诚/情绪/亲近/执念 ' +
          [s.loyalty, s.mood, s.closeness, s.obsession].join('/')
      )
    })
  }
  // 手动把四名队员重新套一遍平衡数值，并把被旧版撑起来的面板压回去。
  function rebalance(p) {
    var touched = 0
    Object.keys(roles).forEach((key) => {
      var r = roles[key],
        m = get(p, key)
      if (!m) {
        p.tell('§7' + r.name + ' · 不在本维度或未加载，靠近后重试')
        return
      }
      var oldHp = Math.ceil(m.maxHealth)
      var oldAtk = Math.round(m.getAttribute(A.ATTACK_DAMAGE).getValue() * 10) / 10
      setup(m, key, false)
      var newHp = Math.ceil(m.maxHealth)
      var newAtk = Math.round(m.getAttribute(A.ATTACK_DAMAGE).getValue() * 10) / 10
      p.tell(
        '§a' + r.name + ' §7生命 ' + oldHp + ' → §f' + newHp + ' §7攻击 ' + oldAtk + ' → §f' + newAtk
      )
      touched++
    })
    if (touched) p.tell('§b已按平衡数值重置 ' + touched + ' 名队员（护甲改由身上装备提供）。')
  }
  global.mkSquad = {
    roles: roles,
    roster: roster,
    roleOf: roleOf,
    ownerOf: ownerOf,
    get: get,
    lookup: lookup,
    safeSpot: safeSpot,
    ensure: ensure,
    maxBond: maxBond,
    rifle: rifle,
    inspect: inspect,
    rebalance: rebalance
  }
  // 旧存档里的女仆在 /mkarmy 重跑之前会一直带着旧面板，这里每 10 秒兜一次底：
  // 清掉旧版发的无限抗性/力量，并把面板拉回当前平衡值。
  ServerEvents.tick((e) => {
    var server = e.server
    if (!server || server.tickCount % (global.mkLite === true ? 400 : 200) !== 0) return
    server.players.forEach((p) => {
      Object.keys(roles).forEach((key) => {
        var m = get(p, key)
        if (!m) return
        stripLegacy(m)
        var r = roles[key]
        var hpMul = 1
        try {
          hpMul = Number(m.persistentData.getDouble('mkProgHpMul'))
          if (!hpMul || isNaN(hpMul) || hpMul < 1 || hpMul > 2) hpMul = 1
        } catch (err) {
          hpMul = 1
        }
        var targetHp = r.hp * hpMul
        var inst = m.getAttribute(A.MAX_HEALTH)
        if (Math.abs(inst.getBaseValue() - targetHp) > 0.01) {
          inst.setBaseValue(targetHp)
          m.getAttribute(A.ATTACK_DAMAGE).setBaseValue(r.atk)
          m.getAttribute(A.MOVEMENT_SPEED).setBaseValue(r.speed)
          m.getAttribute(A.ARMOR).setBaseValue(r.armor || 0)
          m.getAttribute(A.ARMOR_TOUGHNESS).setBaseValue(r.tough || 0)
          m.getAttribute(A.KNOCKBACK_RESISTANCE).setBaseValue(r.kb || 0)
          if (m.health > targetHp) m.setHealth(targetHp)
        }
      })
    })
  })
  ServerEvents.commandRegistry(e => {
    e.register(e.commands.literal('mkarmy').executes(c => (ensure(c.source.playerOrException) ? 1 : 0)))
    e.register(
      e.commands.literal('mkbalance').executes(c => {
        rebalance(c.source.playerOrException)
        return 1
      })
    )
    e.register(
      e.commands.literal('mkcheck').executes(c => {
        inspect(c.source.playerOrException)
        return 1
      })
    )
  })
})()
