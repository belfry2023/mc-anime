// 女仆小队快捷键（右侧数字小键盘）— 客户端专用
// 不再注册 KeyMapping：直接在 InputEvent$Key$Pre 阶段拦截小键盘按键，
// 这样不会和 CustomNPCs 场景键 / SexMod 抢同一个键，也不会出现
// 「同一键注册两个 KeyMapping 只触发一个」的问题；Shift 状态从事件里精确读取。
global.mkSquadKey = function (event) {
  try {
    var key = Number(event.key)
    if (key < 320 || key > 330) return false
    if (Number(event.action) !== 1) return false // 只处理按下，忽略释放/连发

    var MC = Java.loadClass('net.minecraft.client.Minecraft')
    var mc = MC.getInstance()
    if (!mc || !mc.player || mc.screen != null) return false

    var shift = (Number(event.modifiers) & 1) !== 0 // GLFW_MOD_SHIFT

    var cmd = null
    switch (key) {
      case 321: cmd = shift ? 'mksq skill saint' : 'mksq ult saint'; break
      case 322: cmd = shift ? 'mksq skill star' : 'mksq ult star'; break
      case 323: cmd = shift ? 'mksq skill fox' : 'mksq ult fox'; break
      case 324: cmd = shift ? 'mksq skill magic' : 'mksq ult magic'; break
      case 325: cmd = 'mksq focus'; break
      case 326: cmd = 'mksq burst'; break
      case 327: cmd = 'mksq hold'; break
      case 328: cmd = 'mksq auto'; break
      case 329: cmd = 'mksq guard'; break
      case 320: cmd = 'mksq retreat'; break
      case 330: cmd = 'mksq'; break
    }
    if (!cmd) return false

    try {
      mc.player.connection.sendCommand(cmd)
    } catch (e1) {
      try {
        mc.player.connection.sendUnsignedCommand(cmd)
      } catch (e2) {
        try {
          mc.player.chat('/' + cmd)
        } catch (e3) {
          console.warn('[MKSQ] 发送命令失败: ' + e3)
        }
      }
    }
    return true // 拦下这次按键，避免别的模组同键触发
  } catch (err) {
    console.warn('[MKSQ] 按键处理失败: ' + err)
    return false
  }
}
