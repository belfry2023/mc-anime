// 女仆小队快捷键（右侧数字小键盘）— 客户端专用，startup_scripts
// 每个物理键只注册一个 KeyMapping；按住 Shift 时同一键改发「技能」而不是「大招」。
;(function () {
  if (!Platform.isClientEnvironment()) return
  var Key = Java.loadClass('net.minecraft.client.KeyMapping')
  var MC = Java.loadClass('net.minecraft.client.Minecraft')
  var CAT = '女仆小队（小键盘）'

  // code: GLFW 键码（小键盘 0~9 = 320~329，小数点 = 330）
  var binds = [
    { id: 'k1', label: 'KP1 圣女（Shift=技能）', code: 321, cmd: 'mksq ult saint', alt: 'mksq skill saint' },
    { id: 'k2', label: 'KP2 斯塔（Shift=技能）', code: 322, cmd: 'mksq ult star', alt: 'mksq skill star' },
    { id: 'k3', label: 'KP3 狐狸（Shift=技能）', code: 323, cmd: 'mksq ult fox', alt: 'mksq skill fox' },
    { id: 'k4', label: 'KP4 魔法（Shift=技能）', code: 324, cmd: 'mksq ult magic', alt: 'mksq skill magic' },
    { id: 'k5', label: 'KP5 集火（准星目标）', code: 325, cmd: 'mksq focus' },
    { id: 'k6', label: 'KP6 全队合击', code: 326, cmd: 'mksq burst' },
    { id: 'k7', label: 'KP7 停手', code: 327, cmd: 'mksq hold' },
    { id: 'k8', label: 'KP8 自动战斗', code: 328, cmd: 'mksq auto' },
    { id: 'k9', label: 'KP9 护卫', code: 329, cmd: 'mksq guard' },
    { id: 'k0', label: 'KP0 撤退', code: 320, cmd: 'mksq retreat' },
    { id: 'kdot', label: 'KP. 小队状态', code: 330, cmd: 'mksq' }
  ]

  var regs = []

  ForgeModEvents.onEvent('net.minecraftforge.client.event.RegisterKeyMappingsEvent', function (e) {
    binds.forEach(function (b) {
      try {
        var k = new Key(b.label, b.code, CAT)
        e.register(k)
        regs.push({ key: k, cmd: b.cmd, alt: b.alt, id: b.id })
      } catch (err) {
        console.warn('[MKSQ] 注册快捷键失败 ' + b.id + ': ' + err)
      }
    })
  })

  function isShifting(mc) {
    try {
      if (mc.options && mc.options.keyShift) return mc.options.keyShift.isDown()
    } catch (e1) {}
    try {
      return mc.player.isShiftKeyDown()
    } catch (e2) {}
    try {
      return mc.player.isCrouching()
    } catch (e3) {}
    return false
  }

  function send(mc, cmd) {
    try {
      mc.player.connection.sendCommand(cmd)
      return
    } catch (e1) {}
    try {
      mc.player.connection.sendUnsignedCommand(cmd)
      return
    } catch (e2) {}
    try {
      mc.player.chat('/' + cmd)
    } catch (e3) {
      console.warn('[MKSQ] 发送命令失败: ' + e3)
    }
  }

  ForgeEvents.onEvent('net.minecraftforge.event.TickEvent$ClientTickEvent', function (e) {
    if (String(e.phase) !== 'END') return
    var mc = MC.getInstance()
    if (!mc || !mc.player || mc.screen != null) return
    var shifted = isShifting(mc)
    for (var i = 0; i < regs.length; i++) {
      var r = regs[i]
      var clicks = 0
      while (r.key.consumeClick()) clicks++
      if (clicks <= 0) continue
      var cmd = shifted && r.alt ? r.alt : r.cmd
      send(mc, cmd)
    }
  })
})()
