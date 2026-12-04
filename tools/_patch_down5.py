# -*- coding: utf-8 -*-
"""倒地机制 v2（不关 AI）+ 新增 ASCII 诊断命令 /mkdiag。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()


def must(old, new, label):
    global s
    if old not in s:
        raise SystemExit('MARKER NOT FOUND: ' + label)
    s = s.replace(old, new, 1)
    print('patched: ' + label)


# 1) 重写 down()：不关 AI，改用重伤 buff
i = s.find('  function down(e) {')
j = s.find('  function death(ev) {')
if i < 0 or j < 0 or j < i:
    raise SystemExit('MARKER NOT FOUND: down() block')

new_down = """  var MobEffects = Java.loadClass('net.minecraft.world.effect.MobEffects')
  var MobEffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')

  function down(e) {
    if (e.tags.contains('mk_down')) {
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
    try {
      e.addEffect(new MobEffectInstance(MobEffects.MOVEMENT_SLOWDOWN, 620, 3, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.WEAKNESS, 620, 2, false, false, true))
      e.addEffect(new MobEffectInstance(MobEffects.DIG_SLOWDOWN, 620, 2, false, false, true))
    } catch (errEff) {}
    var p = e.getOwner()
    fx.play(e, 'ward', null, p)
    if (p) p.tell('\\u00a7c' + names[s.roleOf(e)] + ' is badly hurt! Hold Shift near her 5s to revive (auto recover in 30s).')
    return true
  }
"""
s = s[:i] + new_down + s[j:]
print('patched: down() v2')

# 2) revive() 清 buff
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

# 3) 接管旧倒地时开 AI
must(
    """            if (DOWNED[uid]) return
            DOWNED[uid] = e""",
    """            if (DOWNED[uid]) return
            DOWNED[uid] = e
            try {
              e.setNoAi(false)
            } catch (errAi2) {}""",
    'adopt clears NoAi',
)

# 4) 追加 ASCII 诊断命令 /mkdiag（不替换旧的 /mkcombo）
diag = """

  // ===== /mkdiag : ASCII 诊断，用来确认真实 entity id 与倒地状态 =====
  event.register(
    event.commands.literal('mkdiag').executes(function (ctx) {
      try {
        var p = ctx.source.playerOrException
        p.tell('\\u00a77[hooks] ' + (global.mkComboHooks ? 'registered' : 'MISSING'))
        p.tell('\\u00a77[downed registry] ' + Object.keys(DOWNED).length)
        var box = p.boundingBox.inflate(32)
        var raw = p.level.getEntitiesWithin(box)
        p.tell('\\u00a77[entities within 32] ' + (raw ? raw.length : 'null'))
        var hist = {}
        var maids = []
        for (var i = 0; i < (raw ? raw.length : 0); i++) {
          var e = raw[i]
          var k = String(e.type)
          hist[k] = (hist[k] || 0) + 1
          if (k.indexOf('maid') >= 0) maids.push(e)
        }
        var keys = Object.keys(hist).sort(function (a, b) {
          return hist[b] - hist[a]
        })
        p.tell(
          '\\u00a77[types] ' +
            keys
              .slice(0, 10)
              .map(function (k) {
                return k + ' x' + hist[k]
              })
              .join(', ')
        )
        p.tell('\\u00a77[maid-like] ' + maids.length + '  (maidId const = ' + maidId + ')')
        for (var n = 0; n < Math.min(6, maids.length); n++) {
          var m = maids[n]
          var d = m.persistentData
          var own = null
          try {
            own = m.getOwner()
          } catch (errOwn) {}
          p.tell(
            '\\u00a7e' +
              String(m.type) +
              ' hp=' +
              Math.round(m.health) +
              '/' +
              Math.round(m.maxHealth) +
              ' down=' +
              (m.tags.contains('mk_down') ? 'YES' : 'no') +
              ' noAi=' +
              (m.isNoAi() ? 'on' : 'off') +
              ' rescue=' +
              d.getInt('mkRevive') +
              ' left=' +
              Math.max(0, Math.round((d.getLong('mkDownEnd') - clock(m)) / 20)) +
              's owner=' +
              (own ? String(own.name) : 'null')
          )
        }
      } catch (errDiag) {
        console.error('[MKSQ] mkdiag error: ' + errDiag)
      }
      return 1
    })
  )
"""

anchor = "  event.register(node)"
if anchor not in s:
    raise SystemExit('MARKER NOT FOUND: register anchor')
s = s.replace(anchor, anchor + diag, 1)
print('patched: /mkdiag appended')

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('written %d bytes' % len(s.encode('utf-8')))
