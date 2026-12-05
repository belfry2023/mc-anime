// priority: 100
// 死亡不掉落（以及几条常用的舒适度规则）
// 说明：开关都在下面这个对象里，想要哪种改 true/false 即可，改完 /kubejs reload server_scripts

var MK_GAMERULES = {
  keepInventory: true,   // 死亡不掉落
  doImmediateRespawn: false, // 死亡后直接复活（不弹死亡界面）
  showDeathMessages: true,
  // 战争模块需要地形破坏：允许怪物/爆炸破方、不让含火延烧控制失控
  mobGriefing: true,
  tntExplodes: true,
  doFireTick: false
}

var mkGamerulesApplied = false

function mkApplyGamerules(server) {
  if (!server) return
  Object.keys(MK_GAMERULES).forEach(function (key) {
    var value = MK_GAMERULES[key]
    if (value === null || value === undefined) return
    try {
      server.runCommandSilent('gamerule ' + key + ' ' + String(value))
    } catch (err) {
      console.error('[MKGAMERULE] 设置 ' + key + ' 失败: ' + err)
    }
  })
  try {
    var keep = server.runCommandSilent('gamerule keepInventory')
    console.info('[MKGAMERULE] 已应用: keepInventory = ' + keep)
  } catch (err) {
    console.info('[MKGAMERULE] 已应用 gamerules（读取校验失败: ' + err + '）')
  }
}

// 进入世界时自动应用一次
ServerEvents.loaded(function (event) {
  mkGamerulesApplied = true
  mkApplyGamerules(event.server)
})

// 兜底：如果是用 /kubejs reload 热重载进来的（loaded 不会再触发），第一 tick 补一次
ServerEvents.tick(function (event) {
  if (mkGamerulesApplied) return
  mkGamerulesApplied = true
  mkApplyGamerules(event.server)
})

// 手动重新应用（例如从别的存档切回来）
ServerEvents.commandRegistry(function (event) {
  var L = event.commands.literal
  event.register(L('mkgamerule').executes(function (ctx) {
    var player = ctx.source.player
    mkApplyGamerules(ctx.source.server)
    if (player) player.tell('§a[MK] 已重新应用游戏规则（死亡不掉落 = ' + MK_GAMERULES.keepInventory + '）')
    return 1
  }))
})
