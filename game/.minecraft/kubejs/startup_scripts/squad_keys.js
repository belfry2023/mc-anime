// 女仆小队快捷键（右侧数字小键盘）— 客户端专用，startup_scripts
;(function () {
  if (!Platform.isClientEnvironment()) return
  var Key = Java.loadClass('net.minecraft.client.KeyMapping')
  var MC = Java.loadClass('net.minecraft.client.Minecraft')
  var CAT = '女仆小队（小键盘）'

  // code: GLFW 键码；shift: true 表示按住 Shift 才触发
  var binds = [
    { id: 'saint_ult', label: 'KP1 圣女·大招', code: 321, shift: false, cmd: 'mksq ult saint' },
    { id: 'star_ult', label: 'KP2 斯塔·大招', code: 322, shift: false, cmd: 'mksq ult star' },
    { id: 'fox_ult', label: 'KP3 狐狸·大招', code: 323, shift: false, cmd: 'mksq ult fox' },
    { id: 'magic_ult', label: 'KP4 魔法·大招', code: 324, shift: false, cmd: 'mksq ult magic' },
    { id: 'saint_skill', label: 'KP1+Shift 圣女·技能', code: 321, shift: true, cmd: 'mksq skill saint' },
    { id: 'star_skill', label: 'KP2+Shift 斯塔·技能', code: 322, shift: true, cmd: 'mksq skill star' },
    { id: 'fox_skill', label: 'KP3+Shift 狐狸·技能', code: 323, shift: true, cmd: 'mksq skill fox' },
    { id: 'magic_skill', label: 'KP4+Shift 魔法·技能', code: 324, shift: true, cmd: 'mksq skill magic' },
    { id: 'focus', label: 'KP5 集火（准星目标）', code: 325, shift: false, cmd: 'mksq focus' },
    { id: 'burst', label: 'KP6 全队合击', code: 326, shift: false, cmd: 'mksq burst' },
    { id: 'hold', label: 'KP7 停手', code: 327, shift: false, cmd: 'mksq hold' },
    { id: 'auto', label: 'KP8 自动战斗', code: 328, shift: false, cmd: 'mksq auto' },
    { id: 'guard', label: 'KP9 护卫', code: 329, shift: false, cmd: 'mksq guard' },
    { id: 'retreat', label: 'KP0 撤退', code: 320, shift: false, cmd: 'mksq retreat' },
    { id: 'status', label: 'KP. 小队状态', code: 330, shift: false, cmd: 'mksq' }
  ]

  var regs = []

  ForgeModEvents.onEvent('net.minecraftforge.client.event.RegisterKeyMappingsEvent', function (e) {
    binds.forEach(function (b) {
      try {
        var k = new Key(b.label, b.code, CAT)
        e.register(k)
        regs.push({ key: k, cmd: b.cmd, shift: b.shift, id: b.id })
      } catch (err) {
        console.warn('[MKSQ] 注册快捷键失败 ' + b.id + ': ' + err)
      }
    })
  })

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
    var shifted = false
    try {
      shifted = mc.player.isShiftKeyDown()
    } catch (err) {
      shifted = false
    }
    regs.forEach(function (r) {
      while (r.key.consumeClick()) {
        if (r.shift === shifted) send(mc, r.cmd)
      }
    })
  })
})()
