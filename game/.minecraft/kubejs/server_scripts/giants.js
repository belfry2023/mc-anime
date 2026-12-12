// ===== giants.js · 巨影降临（Wither Storm 事件） =====
// 说明：全部用「原版指令」驱动，不再调用 createEntity / addFreshEntity / getEntitiesWithin
//       等 KubeJS 实体 API（那些调用在凋灵风暴这种特殊实体上会抛 java.lang.Error，
//       JS 的 try/catch 抓不住 Error，会直接变成聊天栏里的「试图执行该命令时出现意外错误」）。
// 指令：
//   /mkstorm              视线前方 28 格召唤凋灵风暴
//   /mkstorm stop         清掉场上所有凋灵风暴并撤掉血条
//   /mkstorm status       查看状态
//   /mkgiantnight on|off  夜晚随机降临（默认关）
//   /mkgiantreward on|off 击杀/消失奖励（默认开）
//   /mkping               自检：命令通道是否正常
const GIANT_ID = 'witherstormmod:wither_storm'
// 注意：summon 的 Tags 在这个实体上不生效（实测带 tag 的选择器永远匹配 0），
// 所以判定 / 取血量一律「只按实体类型」选，不依赖 tag。
const SEL_GIANT = '@e[type=' + GIANT_ID + ']'
const SEL_ONE = '@e[type=' + GIANT_ID + ',limit=1,sort=nearest]'
const BAR = 'mk_storm'
const BAR_NAME = '§5巨影·凋灵风暴'

const STATE = { alive: false, night: false, reward: true, nextRoll: 0, cdUntil: 0 }

function gLog(msg) {
  console.info('[MKGIANT] ' + msg)
}

function cmd(server, line) {
  try {
    return server.runCommandSilent(line)
  } catch (err) {
    console.error('[MKGIANT] cmd fail: ' + line + ' -> ' + err)
    return null
  }
}

function jstr(s) {
  return String(s === null || s === undefined ? '' : s)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/ /g, '\\u0020')
}

// 场上凋灵风暴数量（全用指令判定，不碰实体对象）
function stormCount(server) {
  try {
    // execute if entity <选择器> 命中会返回 1，不再依赖 bossbar 那条链的结果
    var r = cmd(server, 'execute if entity ' + SEL_GIANT)
    return (r && r > 0) ? 1 : 0
  } catch (err) {
    return 0
  }
}

function stormCountTagged(server) {
  try {
    var r = cmd(server, 'execute if entity @e[type=' + GIANT_ID + ',tag=mk_giant]')
    return (r && r > 0) ? 1 : 0
  } catch (err) {
    return 0
  }
}

function startBar(server) {
  cmd(server, 'bossbar remove ' + BAR)
  cmd(server, 'bossbar add ' + BAR + ' {"text":"' + jstr(BAR_NAME) + '","color":"dark_purple"}')
  cmd(server, 'bossbar set ' + BAR + ' color dark_purple')
  cmd(server, 'bossbar set ' + BAR + ' overlay notched_20')
  cmd(server, 'bossbar set ' + BAR + ' max 1000')
  cmd(server, 'bossbar set ' + BAR + ' value 1000')
  cmd(server, 'bossbar set ' + BAR + ' players @a')
}

function syncBar(server) {
  // 血量 → 血条
  cmd(
    server,
    'execute at @p store result bossbar ' + BAR + ' value 1.0 run data get entity ' + SEL_ONE + ' Health'
  )
  // 上限 → 血条上限
  cmd(
    server,
    'execute at @p store result bossbar ' + BAR + ' max 1.0 run data get entity ' +
      SEL_ONE + ' Attributes[{Name:"minecraft:generic.max_health"}].Base'
  )
}

function announce(server, text, subtitle, color) {
  cmd(server, 'title @a times 10 60 20')
  cmd(server, 'title @a subtitle {"text":"' + jstr(subtitle) + '","color":"gray"}')
  cmd(server, 'title @a title {"text":"' + jstr(text) + '","color":"' + (color || 'dark_purple') + '"}')
}

// 在 @p 的视线前方 dist 格召唤（用 execute 的局部坐标算方向，不碰 lookAngle）
function spawnStorm(server, dist, tell, phase) {
  var d = dist || 28
  var ph = (typeof phase === 'number' && phase >= 0) ? phase : 2
  if (tell) tell('§7[mkstorm] 视线前方 ' + d + ' 格召唤（体型阶段 ' + ph + '）…')
  startBar(server)
  var r = cmd(
    server,
    'execute at @p anchored eyes rotated ~ 0 positioned ^ ^ ^' +
      d +
      ' run summon ' +
      GIANT_ID +
      ' ~ ~ ~ {Tags:["mk_giant"],PersistenceRequired:1b}'
  )
  gLog('summon result=' + r)
  var n = stormCount(server)
  if (!n) {
    if (tell) tell('§c召唤没有生效（summon 返回 ' + r + '）——实体 id 可能不对，或 mod 未加载。')
    cmd(server, 'bossbar remove ' + BAR)
    return false
  }
  // 体型：阶段 0 是「初始大小」，用 mod 自己的 phase 指令升到目标阶段
  if (ph > 0) {
    var pr = cmd(server, 'execute as ' + SEL_GIANT + ' run witherstormmod phase set @s ' + ph)
    gLog('phase set ' + ph + ' result=' + pr)
  }
  STATE.alive = true
  syncBar(server)
  announce(server, '巨影降临', '§7它会把地面一块块吸走', 'dark_purple')
  cmd(server, 'execute at @p run playsound minecraft:entity.wither.spawn master @a ~ ~ ~ 1.0 0.5')
  cmd(server, 'execute at @p run particle minecraft:soul_fire_flame ~ ~8 ~ 26 6 26 0.02 120')
  return true
}

// 改变场上已有风暴的体型阶段
function setPhase(ctx, ph) {
  var p = null
  try {
    p = ctx.source.playerOrException
  } catch (err) {
    p = null
  }
  var server = ctx.source.server
  var tell = p ? function (m) { p.tell(m) } : null
  if (!stormCount(server)) {
    if (tell) tell('§c场上没有凋灵风暴，先 /mkstorm 召唤一个。')
    return 0
  }
  var r = cmd(server, 'execute as ' + SEL_GIANT + ' run witherstormmod phase set @s ' + ph)
  gLog('setPhase ' + ph + ' result=' + r)
  if (tell) tell(r ? ('§7体型阶段已设为 §f' + ph + '§7（0 最小 ~ 4 最大）') : '§c设置失败。')
  syncBar(server)
  return r ? 1 : 0
}

ServerEvents.commandRegistry((event) => {
  var L = event.commands.literal

  function playerOf(ctx) {
    try {
      return ctx.source.playerOrException
    } catch (err) {
      return null
    }
  }

  // 召唤公共逻辑：phase 0=初始小体型 1=毁灭者 2=进化毁灭者 3=吞噬者 4=进化吞噬者
  function doStorm(ctx, phase) {
    var p = playerOf(ctx)
    var server = ctx.source.server
    var tell = p ? function (m) { p.tell(m) } : null
    if (tell) tell('§7[mkstorm] 收到指令')
    if (stormCount(server)) {
      if (tell) tell('§c场上已经有凋灵风暴了，先 /mkstorm stop，或用 /mkstorm phase <0-4> 改体型。')
      return 0
    }
    var ok = spawnStorm(server, 28, tell, phase)
    if (tell && ok) {
      var lines = [
        '§5天空裂了。它不止冲你来。',
        '§5它吸走的是方块，也是你站的地方。别停在原地。',
        '§5命令方块的光在它体内滚动，像一颗不肯停的心脏。'
      ]
      tell(lines[Math.floor(Math.random() * lines.length)])
      tell('§7当前体型阶段：§f' + phase + '§7（0 最小 ~ 4 最大）')
    }
    return ok ? 1 : 0
  }

  function phaseCmds(n, label) {
    return L(label).executes((ctx) => doStorm(ctx, n))
  }

  event.register(
    L('mkstorm')
      .executes((ctx) => doStorm(ctx, 2))
      .then(phaseCmds(0, 'small'))
      .then(phaseCmds(1, 'normal'))
      .then(phaseCmds(2, 'big'))
      .then(phaseCmds(3, 'huge'))
      .then(phaseCmds(4, 'max'))
      .then(
        L('phase').then(
          L('0').executes((ctx) => setPhase(ctx, 0))
        ).then(L('1').executes((ctx) => setPhase(ctx, 1)))
          .then(L('2').executes((ctx) => setPhase(ctx, 2)))
          .then(L('3').executes((ctx) => setPhase(ctx, 3)))
          .then(L('4').executes((ctx) => setPhase(ctx, 4)))
      )
      .then(
        L('stop').executes((ctx) => {
          var p = playerOf(ctx)
          var server = ctx.source.server
          var had = stormCount(server)
          cmd(server, 'kill ' + SEL_GIANT)
          cmd(server, 'bossbar remove ' + BAR)
          STATE.alive = false
          if (p) p.tell(had ? '§7已清除场上的凋灵风暴。' : '§7场上没有凋灵风暴。')
          return had ? 1 : 0
        })
      )
      .then(
        L('status').executes((ctx) => {
          var p = playerOf(ctx)
          var server = ctx.source.server
          var n = stormCount(server)
          if (p) {
            p.tell('§7===== 巨影状态 =====')
            p.tell('§7实体 id：§f' + GIANT_ID)
            p.tell('§7场上凋灵风暴：§f' + n + ' 个')
            p.tell('§7带 mk_giant 标记的：§f' + stormCountTagged(server) + ' 个（仅诊断用，判定不依赖它）')
            p.tell('§7夜晚随机降临：' + (STATE.night ? '§a开' : '§c关') + '§7　奖励：' + (STATE.reward ? '§a开' : '§c关'))
            p.tell('§7血条：' + (cmd(server, 'bossbar list') ? '§a已注册' : '§c无'))
          }
          return 1
        })
      )
  )

  event.register(
    L('mkping').executes((ctx) => {
      var p = playerOf(ctx)
      if (p) p.tell('§a[mkping] pong — 脚本命令通道正常')
      return 1
    })
  )

  event.register(
    L('mkgiantnight')
      .executes((ctx) => {
        var p = playerOf(ctx)
        if (p) p.tell('§7用法：/mkgiantnight on|off')
        return 0
      })
      .then(
        L('on').executes((ctx) => {
          STATE.night = true
          STATE.nextRoll = 0
          var p = playerOf(ctx)
          if (p) p.tell('§5夜晚随机降临：§a开§7（每 30 秒掷骰，夜里 12%，30 分钟冷却）')
          return 1
        })
      )
      .then(
        L('off').executes((ctx) => {
          STATE.night = false
          var p = playerOf(ctx)
          if (p) p.tell('§7夜晚随机降临：§c关')
          return 1
        })
      )
  )

  event.register(
    L('mkgiantreward')
      .executes((ctx) => {
        var p = playerOf(ctx)
        if (p) p.tell('§7用法：/mkgiantreward on|off')
        return 0
      })
      .then(
        L('on').executes((ctx) => {
          STATE.reward = true
          var p = playerOf(ctx)
          if (p) p.tell('§7击杀奖励：§a开')
          return 1
        })
      )
      .then(
        L('off').executes((ctx) => {
          STATE.reward = false
          var p = playerOf(ctx)
          if (p) p.tell('§7击杀奖励：§c关')
          return 1
        })
      )
  )
})

// ===== 每秒巡查：血条同步 / 消失播报+奖励 / 夜晚随机降临 =====
ServerEvents.tick((event) => {
  if (global.mkLite === true) return // [MKPERF-LITE]
  var server = event.server
  var now = server.tickCount
  if (now % 20 !== 0) return

  var n = stormCount(server)

  if (n) {
    STATE.alive = true
    syncBar(server)
    if (now % 200 === 0) {
      cmd(server, 'execute at @p run playsound minecraft:entity.warden.listen master @a ~ ~ ~ 0.4 0.55')
      cmd(server, 'execute at @p run particle minecraft:soul_fire_flame ~ ~10 ~ 20 6 20 0.01 30')
      if (Math.random() < 0.35) {
        var lines = [
          '§5……它在你身后移动。',
          '§5天空被撕开了，命令方块的光在往下扫。',
          '§5你听见的不是风声，是它吞掉方块的声音。',
          '§5§o别停下来。跑。'
        ]
        cmd(server, 'tellraw @a {"text":"' + jstr(lines[Math.floor(Math.random() * lines.length)]) + '"}')
      }
    }
  } else if (STATE.alive) {
    STATE.alive = false
    cmd(server, 'bossbar remove ' + BAR)
    announce(server, '巨影被击碎', '§7地面安静了下来', 'light_purple')
    cmd(server, 'tellraw @a {"text":"§7……它终于停了。你听见远处方块重新落回地面的声音。"}')
    if (STATE.reward) {
      cmd(server, 'execute as @a[distance=..160] run give @s minecraft:nether_star 3')
      cmd(server, 'execute as @a[distance=..160] run give @s minecraft:enchanted_golden_apple 8')
      cmd(server, 'execute as @a[distance=..160] run give @s minecraft:totem_of_undying 1')
      cmd(server, 'tellraw @a {"text":"§d你们击碎了巨影，拿到了它的核心。"}')
    }
    gLog('storm gone')
  }

  if (!STATE.night || STATE.alive) return
  if (now < STATE.nextRoll) return
  STATE.nextRoll = now + 600
  if (now < STATE.cdUntil) return
  var t = cmd(server, 'time query daytime')
  if (!t || t < 13000 || t > 23000) return // 只在夜里
  if (Math.random() >= 0.12) return
  STATE.cdUntil = now + 36000
  if (spawnStorm(server, 80, null)) {
    cmd(server, 'tellraw @a {"text":"§5§o夜里……有什么东西站起来了。"}')
    gLog('night auto spawn')
  }
})
