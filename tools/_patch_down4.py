# -*- coding: utf-8 -*-
"""倒地机制重构 v2：
- 不再 setNoAi(true)（这就是「回满血但不会动」的元凶）
- 改为「重伤」状态：伤害免疫 + 缓慢/虚弱/疲劳，30 秒或 Shift 救援后恢复
- /mkcombo 增加实体类型直方图，用来确认女仆的真实 entity id
"""
import io, re

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()


def must(old, new, label):
    global s
    if old not in s:
        raise SystemExit('MARKER NOT FOUND: ' + label)
    s = s.replace(old, new, 1)
    print('patched: ' + label)


# --- 1) down() 重写：不关 AI，改成重伤 buff ---
i = s.find('  function down(e) {')
j = s.find('  function death(ev) {')
if i < 0 or j < 0 or j < i:
    raise SystemExit('MARKER NOT FOUND: down() block')

new_down = """  var MobEffects = Java.loadClass('net.minecraft.world.effect.MobEffects')
  var MobEffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')

  function down(e) {
    if (e.tags.contains('mk_down')) {
      // 旧版本可能把她 AI 关了：重新接管时一定打开，否则会「站着不动」
      try {
        e.setNoAi(false)
      } catch (errAi0) {}
      return false
    }
    var d = e.persistentData,
      t = clock(e)
    e.setHealth(1)
    e.addTag('mk_down')
    d.putLong('mkDownEnd', t + 600)
    d.putInt('mkRevive', 0)
    try {
      DOWNED[String(e.uuid)] = e
    } catch (errReg) {}
    try {
      e.setNoAi(false)
    } catch (errAi) {}
    // 重伤表现：走不快、打不动，但仍然活动（不会僵死）
    try {
      e.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SLOWDOWN, 620, 3, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.WEAKNESS, 620, 2, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.DIG_SLOWDOWN, 620, 2, false, false, true))
    } catch (errEff) {}
    var p = e.getOwner()
    fx.play(e, 'ward', null, p)
    if (p)
      p.tell(
        '\\u00a7c' +
          names[s.roleOf(e)] +
          ' \\u91cd\\u4f24\\u4e86\\uff01\\u9760\\u8fd1\\u5979\\u6309\\u4f4f Shift 5 \\u79d2\\u6551\\u8d77\\uff0830 \\u79d2\\u540e\\u81ea\\u884c\\u6062\\u590d\\uff09\\u3002'
      )
    return true
  }
"""
s = s[:i] + new_down + s[j:]
print('patched: down() rewritten (no NoAi)')

# --- 2) revive() 清状态 ---
must(
    """  function revive(m, p) {
    var d = m.persistentData""",
    """  function revive(m, p) {
    var d = m.persistentData
    try {
      m.removeEffect(MobEffects.MOVEMENT_SLOWDOWN)
      m.removeEffect(MobEffects.WEAKNESS)
      m.removeEffect(MobEffects.DIG_SLOWDOWN)
    } catch (errEff2) {}""",
    'revive() clear effects',
)

# --- 3) 旧倒地接管时强制开 AI ---
must(
    """            var uid = String(e.uuid)
            if (DOWNED[uid]) return
            DOWNED[uid] = e""",
    """            var uid = String(e.uuid)
            if (DOWNED[uid]) return
            DOWNED[uid] = e
            try {
              e.setNoAi(false)
            } catch (errAi2) {}""",
    'adopt: clear NoAi',
)

# --- 4) /mkcombo 加实体类型直方图 ---
must(
    "        p.tell('\\u00a7732 \\u683c\\u5185\\u5973\\u4ec6\\u6570: ' + md)",
    """        p.tell('\\u00a7732 \\u683c\\u5185\\u5973\\u4ec6\\u6570: ' + md)
        var hist = {}
        area.forEach(function (e) {
          var k = String(e.type)
          hist[k] = (hist[k] || 0) + 1
        })
        var keys = Object.keys(hist).sort(function (a, b) {
          return hist[b] - hist[a]
        })
        var shown = keys.slice(0, 8).map(function (k) {
          return k + 'x' + hist[k]
        })
        p.tell('\\u00a7732 \\u683c\\u5185\\u5b9e\\u4f53: ' + shown.join(', '))""",
    'mkcombo histogram',
)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('written %d bytes' % len(s.encode('utf-8')))
