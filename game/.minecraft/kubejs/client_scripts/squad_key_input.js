// 女仆小队快捷键：统一的「发命令 + 去重」出口（客户端，唯一输入路径）
// startup_scripts/squad_keys.js 只负责把按键注册进「控制」界面（占位/可改键），
// 真正的触发全部走这里的 InputEvent$Key：它带 GLFW 原始修饰键，Shift 判定可靠。
// 300ms 内同一条命令只发一次，避免按键长按的系统连发导致重复放大招。
global.mkSquadSend = function (cmd) {
  try {
    var now = Date.now()
    if (global.mkSquadLastCmd === cmd && now - (global.mkSquadLastAt || 0) < 300) return false
    global.mkSquadLastCmd = cmd
    global.mkSquadLastAt = now

    var MC = Java.loadClass('net.minecraft.client.Minecraft')
    var mc = MC.getInstance()
    if (!mc || !mc.player) return false
    console.info('[MKSQ] send ' + cmd)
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
          return false
        }
      }
    }
    return true
  } catch (err) {
    console.warn('[MKSQ] 发送失败: ' + err)
    return false
  }
}

// Forge 1.20.1 只有 InputEvent$Key（没有 $Key$Pre），且不可取消；
// 这里只做「事件 → 命令」的转发，与别的模组抢键由启动器自动清理 options.txt 解决。
global.mkSquadKey = function (event) {
  try {
    var get = function (prop, m) {
      try {
        if (typeof event[m] === 'function') return event[m]()
      } catch (e0) {}
      try {
        return event[prop]
      } catch (e1) {}
      return undefined
    }
    var key = Number(get('key', 'getKey'))
    var action = Number(get('action', 'getAction'))
    var mods = Number(get('modifiers', 'getModifiers'))
    if (!(key >= 320 && key <= 330)) return false
    if (action !== 1) return false

    var MC = Java.loadClass('net.minecraft.client.Minecraft')
    var mc = MC.getInstance()
    if (!mc || !mc.player || mc.screen != null) return false

    // GLFW 修饰位：SHIFT=1, CONTROL=2, ALT=4, SUPER=8
        // 只接受 Shift 作为「技能」修饰键；Ctrl/Alt 组合交给别的模组（如 SexMod 的 Ctrl+KP5）
    if (((mods | 0) & 6) !== 0) return false
var shift = ((mods | 0) & 1) !== 0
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
    return global.mkSquadSend(cmd)
  } catch (err) {
    console.warn('[MKSQ] 按键处理失败: ' + err)
    return false
  }
}
