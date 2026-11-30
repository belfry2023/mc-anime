// 女仆小队快捷键（右侧数字小键盘）— 客户端专用
// 不注册 KeyMapping：直接监听 Forge 的 InputEvent$Key（1.20.1 没有 $Key$Pre 子类）。
// 好处：不会出现「同一键注册两个 KeyMapping 只触发一个」的问题，Shift 状态直接从
// 事件的 modifiers 位掩码读取（GLFW_MOD_SHIFT = 1），比在 tick 里问玩家是否蹲下可靠。
// 该事件不可取消，所以别的模组同键位仍会触发 —— 那些键用 tools\解绑场景快捷键.bat 清掉。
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

    // 同一 tick 内多次触发时去重（按住不放/连发保护）
    var now = Date.now()
    if (global.mkSquadLast === cmd && now - (global.mkSquadLastAt || 0) < 120) return false
    global.mkSquadLast = cmd
    global.mkSquadLastAt = now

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
    return true // 已处理
  } catch (err) {
    console.warn('[MKSQ] 按键处理失败: ' + err)
    return false
  }
}
