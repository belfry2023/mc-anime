// priority: 10
// TACZ 键位改造（客户端脚本）
//
// 注意：KubeJS 2001.6.5 里 ForgeEvents 只在 startup_scripts 可见，
// 这里只能定义 global 函数，由 startup_scripts/snipe_events.js 转发事件：
//   global.mkTaczMouse(event)       ← InputEvent$MouseButton$Pre
//   global.mkTaczClientTick(event)  ← TickEvent$ClientTickEvent
//
// 1) 右键：点一下 = 开镜并保持；每再点一次 = 倍率 +1；
//          已在最高档时再点 = 直接回腰射（不再先绕一圈最小倍率）。
// 2) 开镜瞬间的档位复位由 server_scripts/tacz_zoom.js 负责（倍率档位存在瞄具 NBT 里）。
// 3) 趴下：Ctrl+V 点一下切换（TACZ 自带），趴着时按 Ctrl 不会把你顶起来；
//          蹲 / 跳 会解除趴下。
//
// 前置（必须一致，否则和 TACZ 自己的按键逻辑打架）：
//   config/tacz-client.toml :  HoldToAim = false、HoldToCrawl = false
//   options.txt            :  key_key.tacz.aim.desc = key.keyboard.unknown
//                            （开镜完全交给本脚本）

;(function () {
  if (!Platform.isClientEnvironment()) return

  var MC = Java.loadClass('net.minecraft.client.Minecraft')
  var IGun = Java.loadClass('com.tacz.guns.api.item.IGun')
  var IAtt = Java.loadClass('com.tacz.guns.api.item.IAttachment')
  var AttType = Java.loadClass('com.tacz.guns.api.item.attachment.AttachmentType')
  var GunOp = Java.loadClass('com.tacz.guns.api.client.gameplay.IClientPlayerGunOperator')
  var ZoomKey = Java.loadClass('com.tacz.guns.client.input.ZoomKey')
  var TimelessAPI = Java.loadClass('com.tacz.guns.api.TimelessAPI')

  // pending = 刚按过换挡，等服务器把新档位同步回来
  // crawlAt = 开始趴下的 tick（给一点缓冲，避免按 Ctrl 的那一帧被自己顶起来）
  var st = { pending: false, wait: 0, crawlAt: -1000, crawling: false }
  var EMPTY = 'tacz:empty'

  function mc () { return MC.getInstance() }

  function localPlayer () {
    var c = mc()
    if (!c || !c.player || c.screen != null) return null
    return c.player
  }

  function operator (player) {
    try { return GunOp.fromLocalPlayer(player) } catch (err) { return null }
  }

  function zoomOf (player) {
    try {
      if (!IGun.mainHandHoldGun(player)) return -1.0
      var stack = player.mainHandItem
      var gun = IGun.getIGunOrNull(stack)
      if (gun === null) return -1.0
      return gun.getAimingZoom(stack)
    } catch (err) {
      return -1.0
    }
  }

  // 返回当前瞄具的 { count, index }：count = 该瞄具一共几档，index = 当前第几档（0 起）
  // 拿不到资料时返回 { count: 1, index: 0 }（当作单档，按一下直接退镜）
  function zoomInfo (player) {
    var single = { count: 1, index: 0 }
    try {
      var stack = player.mainHandItem
      var gun = IGun.getIGunOrNull(stack)
      if (gun === null) return single

      var scope = gun.getAttachment(stack, AttType.SCOPE)
      var att = null
      var index = 0
      if (scope && !scope.isEmpty()) {
        att = IAtt.getIAttachmentOrNull(scope)
        if (att !== null) index = att.getZoomNumber(scope)
      }

      var id = gun.getAttachmentId(stack, AttType.SCOPE)
      if (String(id) === EMPTY) id = gun.getBuiltInAttachmentId(stack, AttType.SCOPE)
      if (!id || String(id) === EMPTY) return { count: 1, index: index }

      var opt = TimelessAPI.getClientAttachmentIndex(id)
      if (!opt || !opt.isPresent()) return { count: 1, index: index }
      var zoomArr = opt.get().getZoom()
      var count = (zoomArr && zoomArr.length) ? zoomArr.length : 1
      if (index < 0) index = 0
      if (index > count - 1) index = count - 1
      return { count: count, index: index }
    } catch (err) {
      return single
    }
  }

  function exitAim (op) {
    try { if (op) op.aim(false) } catch (err) {}
    st.pending = false
    st.wait = 0
  }

  // ── 1) 右键：开镜 / 换倍率 / 最高档直接回腰射 ───────────────────
  global.mkTaczMouse = function (event) {
    try {
      if (event.button !== 1 || event.action !== 1) return
      var player = localPlayer()
      if (!player) return
      if (!IGun.mainHandHoldGun(player)) return

      var op = operator(player)
      if (!op) return

      event.setCanceled(true) // 拦掉原版右键：不挖方块、不使用物品

      if (!op.isAim()) {
        op.aim(true) // 腰射 → 开镜（档位由服务端脚本复位到最小）
        st.pending = false
        st.wait = 0
        return
      }

      // 上一次换挡还没同步回来，忽略连点（避免多按一档）
      if (st.pending && st.wait <= 2) return

      var info = zoomInfo(player)
      if (info.index >= info.count - 1) {
        // 已经是最高档：直接回腰射，不再让 TACZ 绕一圈最小倍率
        exitAim(op)
        return
      }

      var before = zoomOf(player)
      try { ZoomKey.onZoomPress() } catch (err) { return }
      st.pending = true
      st.wait = 0
      st.before = before
    } catch (err) {
      if (typeof console !== 'undefined') console.info('[MKTACZ] mouse error: ' + err)
    }
  }

  // ── 2) 每 tick 收尾：换挡确认 + 趴下 ────────────────────────────
  global.mkTaczClientTick = function (event) {
    try {
      if (String(event.phase) !== 'END') return
      var player = localPlayer()
      if (!player) return
      var op = operator(player)

      // ── 换挡确认：等服务器把档位改过来（最多 3 tick）──
      if (st.pending) {
        st.wait++
        var now = zoomOf(player)
        var moved = now >= 0 && Math.abs(now - st.before) > 0.0001
        if (moved || st.wait > 3) {
          st.pending = false
          st.wait = 0
        }
      }

      if (!op) return

      // ── 趴下 ──
      var crawling = false
      try { crawling = !!op.isCrawl() } catch (err) { return }
      if (crawling && !st.crawling) st.crawlAt = player.tickCount
      st.crawling = crawling
      if (!crawling) return

      // 刚趴下的 8 tick 内不判解除
      if (player.tickCount - st.crawlAt > 8) {
        var o = mc().options
        var cancel = false
        // 注意：冲刺键默认就是 Left Ctrl，和 Ctrl+V 的 Ctrl 是同一个键，
        // 所以这里不能用冲刺键解除趴下，否则一按 Ctrl+V 立刻站起来。
        if (o.keyShift && o.keyShift.isDown) cancel = true
        if (o.keyJump && o.keyJump.isDown) cancel = true
        if (cancel) op.crawl(false)
      }
      // 趴着的时候按住 Ctrl 会触发冲刺并把人顶起来，这里压掉冲刺
      if (mc().options.keySprint && mc().options.keySprint.isDown) {
        try { player.setSprinting(false) } catch (err) {}
      }
    } catch (err) {
      if (typeof console !== 'undefined') console.info('[MKTACZ] tick error: ' + err)
    }
  }
})()
