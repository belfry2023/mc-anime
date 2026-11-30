// 小队连携：倒地救援 / 羁绊减伤 / 绝对守护（服务端处理器在 squad_combo.js）
;(function () {
  var events = { LivingHurtEvent: 'hurt', LivingDeathEvent: 'death' }
  Object.keys(events).forEach(function (name) {
    ForgeEvents.onEvent('net.minecraftforge.event.entity.living.' + name, function (e) {
      if (e.entity.level.isClientSide()) return
      var h = global.mkComboHooks
      if (!h) return
      try {
        h[events[name]](e)
      } catch (error) {
        console.error('[小队连携] ' + name + ' ' + error)
      }
    })
  })
})()
