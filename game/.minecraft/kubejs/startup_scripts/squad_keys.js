// 女仆小队快捷键（右侧数字小键盘）— 客户端专用，startup_scripts
// 本文件只做两件事：
//   1) 把 11 个按键注册进「选项 → 控制」界面（可在那里看到/改键，分类「女仆小队（小键盘）」）；
//   2) 不负责触发！触发统一由 client_scripts/squad_key_input.js 的 InputEvent$Key 完成，
//      因为那里能拿到 GLFW 的修饰键，Shift=技能 的判定才可靠。
// （旧版在这里用 KeyMapping.consumeClick + options.keyShift.isDown 判定，两个都不稳：
//   按键长按会被系统连发重复触发，keyShift.isDown 在某些帧里读不到。）
;(function () {
  if (!Platform.isClientEnvironment()) return
  var Key = Java.loadClass('net.minecraft.client.KeyMapping')
  var CAT = '女仆小队（小键盘）'

  var binds = [
    { label: 'KP1 圣女（Shift=技能）', code: 321 },
    { label: 'KP2 斯塔（Shift=技能）', code: 322 },
    { label: 'KP3 狐狸（Shift=技能）', code: 323 },
    { label: 'KP4 魔法（Shift=技能）', code: 324 },
    { label: 'KP5 集火（准星目标）', code: 325 },
    { label: 'KP6 全队合击', code: 326 },
    { label: 'KP7 停手', code: 327 },
    { label: 'KP8 自动战斗', code: 328 },
    { label: 'KP9 护卫', code: 329 },
    { label: 'KP0 撤退', code: 320 },
    { label: 'KP. 小队状态', code: 330 }
  ]

  ForgeModEvents.onEvent('net.minecraftforge.client.event.RegisterKeyMappingsEvent', function (e) {
    binds.forEach(function (b) {
      try {
        e.register(new Key(b.label, b.code, CAT))
      } catch (err) {
        console.warn('[MKSQ] 注册快捷键失败 ' + b.label + ': ' + err)
      }
    })
  })
})()
