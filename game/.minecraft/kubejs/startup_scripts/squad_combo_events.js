// Squad combo bridge: LivingHurtEvent / LivingDeathEvent -> global.mkComboHooks
// (server-side implementation lives in server_scripts/squad_combo.js)
// NOTE: keep this file ASCII-only; non-ASCII comments here previously got mangled
// into a single line and swallowed the whole IIFE (hooks never registered).

(function () {
  var events = {
    LivingHurtEvent: 'hurt',
    LivingDeathEvent: 'death'
  }

  Object.keys(events).forEach(function (name) {
    ForgeEvents.onEvent('net.minecraftforge.event.entity.living.' + name, function (e) {
      try {
        if (!e || !e.entity) return
        if (e.entity.level.isClientSide()) return
        var h = global.mkComboHooks
        if (!h || typeof h[events[name]] !== 'function') return
        h[events[name]](e)
      } catch (error) {
        console.error('[MKCOMBO] ' + name + ' error: ' + error)
      }
    })
  })
})()
