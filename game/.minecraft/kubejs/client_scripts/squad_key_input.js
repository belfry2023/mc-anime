// 女仆小队快捷键：统一的「发命令 + 去重」出口（客户端）
// 两条输入路径都会调它：
//   1) startup_scripts/squad_keys.js ← KeyMapping（MC 原生按键队列）
//   2) 本文件的 InputEvent$Key 监听（兜底，直接读 GLFW 键码）
// 120ms 内同一条命令只发一次，所以两条路径同时命中也不会重复放大招。
global.mkSquadSend = function (cmd) {
  try {
    var now = Date.now()
    if (global.mkSquadLastCmd === cmd && now - (global.mkSquadLastAt || 0) < 120) return false
    global.mkSquadLastCmd = cmd
    global.mkSquadLastAt = now

    var MC = Java.loadClass('net.minecraft.client.Minecraft')
    var mc = MC.getInstance()
    if (!mc || !mc.player) return false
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
// 这里只做「事件 → 命令」的兜底转发，与别的模组的抢键由启动器自动清理 options.txt 解决。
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

    var shift = (mods & 1) !== 0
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
