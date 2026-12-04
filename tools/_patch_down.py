# -*- coding: utf-8 -*-
"""倒地/救援加固：把「致命伤害」直接转成倒地状态，不再依赖 LivingDeathEvent 被取消。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()

old_death = """  function death(ev) {
    var e = ev.entity
    if (String(e.type) !== maidId || !s.roleOf(e) || e.tags.contains('mk_down')) return false
    var src = ev.source
    if (src.is(Types.GENERIC_KILL) || src.is(Types.FELL_OUT_OF_WORLD)) return false
    ev.setCanceled(true)
    var d = e.persistentData,
      t = clock(e)
    e.setHealth(1)
    e.addTag('mk_down')
    d.putLong('mkDownEnd', t + 600)
    d.putInt('mkRevive', 0)
    try {
      e.setNoAi(true)
    } catch (err) {}
    var p = e.getOwner()
    fx.play(e, 'ward', null, p)
    if (p) p.tell('\u00a7c' + names[s.roleOf(e)] + ' \u5012\u4e0b\u4e86\uff01\u9760\u8fd1\u5979\u6309\u4f4f Shift 5 \u79d2\u6551\u8d77\uff0830 \u79d2\u540e\u81ea\u884c\u82cf\u9192\uff09\u3002')
    return true
  }"""

new_block = """  function down(e) {
    if (e.tags.contains('mk_down')) return false
    var d = e.persistentData,
      t = clock(e)
    e.setHealth(1)
    e.addTag('mk_down')
    d.putLong('mkDownEnd', t + 600)
    d.putInt('mkRevive', 0)
    try {
      e.setNoAi(true)
      e.setDeltaMovement(0, -0.1, 0)
    } catch (err) {}
    var p = e.getOwner()
    fx.play(e, 'ward', null, p)
    if (p)
      p.tell(
        '\u00a7c' +
          names[s.roleOf(e)] +
          ' \u5012\u4e0b\u4e86\uff01\u9760\u8fd1\u5979\u6309\u4f4f Shift 5 \u79d2\u6551\u8d77\uff0830 \u79d2\u540e\u81ea\u884c\u82cf\u9192\uff09\u3002'
      )
    return true
  }
  function death(ev) {
    var e = ev.entity
    if (String(e.type) !== maidId || !s.roleOf(e) || e.tags.contains('mk_down')) return false
    var src = ev.source
    if (src.is(Types.GENERIC_KILL) || src.is(Types.FELL_OUT_OF_WORLD)) return false
    ev.setCanceled(true)
    return down(e)
  }"""

if old_death not in s:
    # 兼容可能存在的旧文案差异：按首尾标记切块替换
    i = s.find('  function death(ev) {')
    j = s.find('  function hurt(ev) {')
    if i < 0 or j < 0 or j < i:
        raise SystemExit('MARKER NOT FOUND')
    s = s[:i] + new_block + '\n' + s[j:]
    print('replaced by markers')
else:
    s = s.replace(old_death, new_block, 1)
    print('replaced exact death()')

old_hurt_head = """    var role = s.roleOf(e)
    if (role) {
      var pct = e.persistentData.getInt('mkBondPct')
      if (pct > 0) ev.setAmount(ev.amount * (1 - pct / 200))
      return
    }"""

new_hurt_head = """    var role = s.roleOf(e)
    if (role) {
      var pct = e.persistentData.getInt('mkBondPct')
      if (pct > 0) ev.setAmount(ev.amount * (1 - pct / 200))
      // 致命伤直接转倒地：不依赖 LivingDeathEvent 是否被取消（其它模组可能插手）
      if (!e.tags.contains('mk_down') && e.health - ev.amount <= 1) {
        ev.setAmount(0)
        down(e)
      }
      return
    }"""

if old_hurt_head not in s:
    raise SystemExit('HURT MARKER NOT FOUND')
s = s.replace(old_hurt_head, new_hurt_head, 1)
print('patched hurt()')

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('written %d bytes' % len(s.encode('utf-8')))
