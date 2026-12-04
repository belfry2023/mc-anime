// 剧情键盘交互（没有鼠标也能玩）
// 数字键 1~9：选对话选项
// 分号 ;：跟最近的人说话 / 点亮最近的灯 / 合上簿子 / 站到碑旁选结局
// Shift + 分号 ;：潜行版（在名字簿上落笔，划掉最近村民的名字）
// 说明：真正的注册在 startup_scripts/snipe_events.js（ForgeEvents 只在 startup 可见）
global.mkStoryLastCmd = ''
global.mkStoryLastAt = 0

global.mkStorySend = function (cmd) {
  try {
    var now = Date.now()
    if (global.mkStoryLastCmd === cmd && now - (global.mkStoryLastAt || 0) < 250) return false
    global.mkStoryLastCmd = cmd
    global.mkStoryLastAt = now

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
          console.warn('[MKSTORY] 发送命令失败: ' + e3)
          return false
        }
      }
    }
    return true
  } catch (err) {
    console.warn('[MKSTORY] 发送失败: ' + err)
    return false
  }
}

global.mkStoryKey = function (event) {
  try {
    var get = function (prop, m) {
      try {
        if (typeof event[m] === 'function') return event[m]()
      } catch (e0) { }
      try {
        return event[prop]
      } catch (e1) { }
      return undefined
    }
    var key = Number(get('key', 'getKey'))
    var action = Number(get('action', 'getAction'))
    if (action !== 1) return false

    var MC = Java.loadClass('net.minecraft.client.Minecraft')
    var mc = MC.getInstance()
    if (!mc || !mc.player) return false
    if (mc.screen != null) return false

    var cmd = null
    if (key >= 49 && key <= 57) cmd = 'mkpick' + (key - 48)      // 1~9
    else if (key === 59) cmd = 'mkact'                            // 分号 ;
    if (!cmd) return false
    return global.mkStorySend(cmd)
  } catch (err) {
    console.warn('[MKSTORY] 按键处理失败: ' + err)
    return false
  }
}
