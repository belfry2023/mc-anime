// priority: 100
// Forge 事件转接器（startup 脚本）
//
// KubeJS 2001.6.5 里 ForgeEvents 只在 startup_scripts 作用域可见，
// server_scripts / client_scripts 里直接写 ForgeEvents.onEvent 会报
// ReferenceError: "ForgeEvents" is not defined。
// 所以统一在这里注册，再转发给对应脚本里的 global 函数。

// ── 狙击补伤（server_scripts/snipe.js 实现） ─────────────────────────
// ── 安全转发：KubeJS 的 ForgeEvents 回调里一旦抛 Java 异常，会直接冒到事件总线
//    把整个存档 tick 崩掉（12-12 15:16/15:21 那次 'main_hand' 枚举崩就是这个原因）。
//    这里统一兜一层 try/catch，脚本再出问题也只是控制台一条报错。
function mkSafeForward(name, event) {
  try {
    var fn = global[name]
    if (typeof fn === 'function') fn(event)
  } catch (errForward) {
    try { console.error('[MKEVENT] ' + name + ' failed: ' + errForward) } catch (errLog) {}
  }
}

ForgeEvents.onEvent('com.tacz.guns.api.event.common.EntityHurtByGunEvent$Pre', event => {
  if (typeof global.mkSnipePre === 'function') global.mkSnipePre(event)
})

ForgeEvents.onEvent('com.tacz.guns.api.event.common.EntityHurtByGunEvent$Post', event => {
  if (typeof global.mkSnipePost === 'function') mkSafeForward('mkSnipePost', event)
})

ForgeEvents.onEvent('net.minecraftforge.event.entity.living.LivingEvent$LivingTickEvent', event => {
  if (typeof global.mkSnipeLivingTick === 'function') mkSafeForward('mkSnipeLivingTick', event)
})

// ── 女仆防 WoM 武器（server_scripts/maid_wom_guard.js 实现） ─────────
// 女仆一旦拿住 wom: 武器，WoM 的动画事件会 (Player) 强转女仆 -> 客户端 ClassCastException 闪退
ForgeEvents.onEvent('net.minecraftforge.event.entity.living.LivingEquipmentChangeEvent', event => {
  if (typeof global.mkWomEquip === 'function') mkSafeForward('mkWomEquip', event)
})

// 玩家拿 wom: 物品右键女仆 -> 取消（别把 WoM 武器塞给女仆）
ForgeEvents.onEvent('net.minecraftforge.event.entity.player.PlayerInteractEvent$EntityInteract', event => {
  if (typeof global.mkWomInteract === 'function') mkSafeForward('mkWomInteract', event)
})

// ── 枪械键位（client_scripts/tacz_input.js 实现，仅客户端注册） ───────
if (Platform.isClientEnvironment()) {
  ForgeEvents.onEvent('net.minecraftforge.client.event.InputEvent$MouseButton$Pre', event => {
    if (typeof global.mkTaczMouse === 'function') mkSafeForward('mkTaczMouse', event)
  })

  ForgeEvents.onEvent('net.minecraftforge.event.TickEvent$ClientTickEvent', event => {
    if (typeof global.mkTaczClientTick === 'function') mkSafeForward('mkTaczClientTick', event)
  })

  // ── 女仆小队小键盘（client_scripts/squad_key_input.js 实现） ───────
  // 注意：Forge 1.20.1 只有 InputEvent$Key（没有 $Key$Pre），且该事件不可取消，
  // 所以这里只做转发；与 CustomNPCs/SexMod 的抢键靠 tools\解绑场景快捷键.bat 清理。
  ForgeEvents.onEvent('net.minecraftforge.client.event.InputEvent$Key', event => {
    if (typeof global.mkSquadKey === 'function') mkSafeForward('mkSquadKey', event)
  })
}
