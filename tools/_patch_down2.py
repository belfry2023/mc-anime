# -*- coding: utf-8 -*-
"""倒地救援重构：独立登记表 + 不依赖 list(p) + /mkcombo 诊断。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()


def must(old, new, label, count=1):
    global s
    if old not in s:
        raise SystemExit('MARKER NOT FOUND: ' + label)
    s = s.replace(old, new, count)
    print('patched: ' + label)


# 1) 登记表
must(
    "  var maidId = 'touhou_little_maid:maid'",
    "  var maidId = 'touhou_little_maid:maid'\n  var DOWNED = {}",
    'DOWNED registry',
)

# 2) down() 里登记
must(
    """    e.setHealth(1)
    e.addTag('mk_down')""",
    """    e.setHealth(1)
    e.addTag('mk_down')
    try {
      DOWNED[String(e.uuid)] = e
    } catch (errReg) {}""",
    'down() register',
)

# 3) revive() 里注销
must(
    """    m.removeTag('mk_down')
    try {
      m.setNoAi(false)
    } catch (err) {}""",
    """    m.removeTag('mk_down')
    try {
      delete DOWNED[String(m.uuid)]
    } catch (errUnreg) {}
    try {
      m.setNoAi(false)
    } catch (err) {}""",
    'revive() unregister',
)

# 4) tick 最后的兜底扫描（不依赖 list(p)）
must(
    """  ServerEvents.tick(function (ev) {
    var server = ev.server
    if (!server || server.tickCount % 5 !== 0) return""",
    """  function nearestPlayerTo(m) {
    var best = null,
      bd = 1e9
    try {
      m.level.players.forEach(function (q) {
        var dd = q.distanceToEntity(m)
        if (dd < bd) {
          bd = dd
          best = q
        }
      })
    } catch (errNp) {}
    return best
  }

  ServerEvents.tick(function (ev) {
    var server = ev.server
    if (!server || server.tickCount % 5 !== 0) return
    // 兜底：所有登记过的倒地女仆，不管她是否还在小队名单里，都要走计时/救援
    try {
      Object.keys(DOWNED).forEach(function (uid) {
        var m = DOWNED[uid]
        if (!m) {
          delete DOWNED[uid]
          return
        }
        if (!m.tags.contains('mk_down')) {
          delete DOWNED[uid]
          return
        }
        var p = m.getOwner()
        if (!p || !p.isPlayer || !p.isPlayer()) p = nearestPlayerTo(m)
        downed(m, p)
      })
    } catch (errSweep) {
      console.error('[MKSQ] sweep error: ' + errSweep)
    }""",
    'tick sweep',
)

# 5) /mkcombo 诊断命令（插在 event.register(node) 之前）
must(
    '  event.register(node)',
    """  event.register(node)

  event.register(
    event.commands.literal('mkcombo').executes(function (ctx) {
      try {
        var p = ctx.source.playerOrException
        p.tell('\u00a77===== \u5c0f\u961f\u8bca\u65ad =====')
        p.tell('\u00a77comboHooks: ' + (global.mkComboHooks ? 'registered' : 'MISSING'))
        p.tell('\u00a77\u5012\u5730\u767b\u8bb0\u8868: ' + Object.keys(DOWNED).length + ' \u4e2a')
        var md = 0
        var area = j.area(p, p.x, p.y, p.z, 32)
        area.forEach(function (e) {
          if (String(e.type) !== maidId) return
          md++
          var d = e.persistentData
          p.tell(
            '\u00a7e- ' +
              e.uuid +
              ' \u00a77hp=' +
              Math.round(e.health) +
              '/' +
              Math.round(e.maxHealth) +
              ' \u5012\u5730=' +
              (e.tags.contains('mk_down') ? 'YES' : 'no') +
              ' \u6551\u63f4=' +
              d.getInt('mkRevive') +
              '/100 \u4f59\u4e0b=' +
              Math.max(0, Math.round((d.getLong('mkDownEnd') - clock(e)) / 20)) +
              's AI=' +
              (e.isNoAi ? (e.isNoAi() ? 'off' : 'on') : '?')
          )
        })
        p.tell('\u00a7732 \u683c\u5185\u5973\u4ec6\u6570: ' + md)
      } catch (errCmd) {
        console.error('[MKSQ] mkcombo error: ' + errCmd)
      }
      return 1
    })
  )""",
    '/mkcombo command',
)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('written %d bytes' % len(s.encode('utf-8')))
