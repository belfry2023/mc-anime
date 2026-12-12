// priority: 5
// TACZ 开镜倍率复位（服务端脚本）
//
// 背景：TACZ 的「当前倍率档位」是存在瞄具物品 NBT 里的（AttachmentItemDataAccessor.ZOOM_NUMBER_TAG），
//       退出瞄准时不会复位，所以「最大倍率关镜 → 再开镜」会直接停在最大档。
// 做法：服务端每 tick 读一次每个玩家的同步瞄准状态，从「没在瞄」变成「正在瞄」的那一 tick，
//       把主手武器上瞄具的倍率档位写回 0（最小倍率）。
//       单机（客户端内置服务端）与联机（专用服务端）都走这段，因为倍率本身就是服务端权威的。

;(function () {
  var MC = null // 不需要 Minecraft 类

  var IGun = Java.loadClass('com.tacz.guns.api.item.IGun')
  var IAtt = Java.loadClass('com.tacz.guns.api.item.IAttachment')
  var AttType = Java.loadClass('com.tacz.guns.api.item.attachment.AttachmentType')
  var IGunOp = Java.loadClass('com.tacz.guns.api.entity.IGunOperator')

  // uuid -> 上一 tick 是否在瞄准
  var lastAiming = {}

  function resetZoomToMin (player) {
    var stack = player.mainHandItem
    if (!stack || !IGun.mainHandHoldGun(player)) return false
    var gun = IGun.getIGunOrNull(stack)
    if (gun === null) return false

    var scope = gun.getAttachment(stack, AttType.SCOPE)
    if (!scope || scope.isEmpty()) return false

    var att = IAtt.getIAttachmentOrNull(scope)
    if (att === null) return false

    var cur = att.getZoomNumber(scope)
    if (cur === 0) return false

    // 改的是瞄具物品的副本，必须重新装回去才会写进武器 NBT
    att.setZoomNumber(scope, 0)
    try {
      gun.installAttachment(stack, scope)
    } catch (err) {
      return false
    }
    return true
  }

  ServerEvents.tick(function (event) {
    try {
      var server = event.server
      if (!server) return
      var players = server.players
      if (!players || players.isEmpty()) return
      if (global.mkLite === true && server.tickCount % 2 !== 0) return // [MKPERF-LITE]

      var it = players.iterator()
      while (it.hasNext()) {
        var p = it.next()
        if (!p || p.isDeadOrDying()) continue
        var key = String(p.uuid)

        var op = null
        try {
          op = IGunOp.fromLivingEntity(p)
        } catch (err) {
          continue
        }
        if (!op) continue

        var aiming = false
        try {
          aiming = !!op.getSynIsAiming()
        } catch (err) {
          continue
        }

        if (aiming && lastAiming[key] !== true) {
          resetZoomToMin(p)
        }
        lastAiming[key] = aiming
      }
    } catch (err) {
      if (typeof console !== 'undefined') console.info('[MKZOOM] tick error: ' + err)
    }
  })
})()
