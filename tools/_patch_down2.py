import io, re, sys

BASE = 'game/.minecraft/kubejs/server_scripts/'

def read(p):
    return io.open(p, encoding='utf-8').read()

def write(p, s):
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)

def need(src, old, name):
    if old not in src:
        print('MISS:', name)
        return False
    return True

# ---------- squad_combo.js ----------
p = BASE + 'squad_combo.js'
s = read(p)
ok = True

helpers = '''  function isSquadMaid(e) {
    if (!e || String(e.type) !== maidId) return false
    try {
      if (String(e.persistentData.getString('mkRole')) !== '') return true
    } catch (errR0) {}
    try {
      var tg = e.tags
      return (
        tg.contains('mk_role_saint') ||
        tg.contains('mk_role_star') ||
        tg.contains('mk_role_fox') ||
        tg.contains('mk_role_magic')
      )
    } catch (errR1) {}
    return false
  }
  // legacy maids created before mkRole existed: rebuild role from the roster
  function repairRoles(p) {
    if (!p || !p.isPlayer || !p.isPlayer()) return 0
    var fixed = 0
    try {
      var r = s.roster(p)
      Object.keys(s.roles).forEach(function (key) {
        var uid = ''
        try {
          uid = String(r.getString(key))
        } catch (errUid) {}
        if (!uid) return
        var m = s.lookup(p.level, uid)
        if (!m || String(m.type) !== maidId) return
        try {
          if (String(m.persistentData.getString('mkRole')) !== key) {
            m.persistentData.putString('mkRole', key)
            m.addTag('mk_role_' + key)
            fixed++
          }
        } catch (errRep) {}
      })
    } catch (errRepair) {}
    return fixed
  }
'''

old_list = """  function list(p) {
    var out = []
    Object.keys(s.roles).forEach((key) => {
      var m = s.get(p, key)
      if (m) out.push([key, m])
    })
    return out
  }
"""
if need(s, old_list, 'list()'):
    s = s.replace(old_list, old_list + helpers, 1)
else:
    ok = False

old_death = "    if (String(e.type) !== maidId || !s.roleOf(e) || e.tags.contains('mk_down')) return false"
if need(s, old_death, 'death guard'):
    s = s.replace(old_death, "    if (!isSquadMaid(e) || e.tags.contains('mk_down')) return false", 1)
else:
    ok = False

old_hurt = """    var role = s.roleOf(e)
    if (role) {"""
if need(s, old_hurt, 'hurt guard'):
    s = s.replace(old_hurt, """    var role = s.roleOf(e)
    if (role || isSquadMaid(e)) {""", 1)
else:
    ok = False

# tick: repair roles of legacy maids every 40 ticks
old_adopt = """          })
        })
      } catch (errAdopt) {}"""
new_adopt = """          })
          try {
            var fixedRoles = repairRoles(p)
            if (fixedRoles > 0) p.tell('\\u00a77[\\u5c0f\\u961f] \\u5df2\\u4fee\\u6b63 ' + fixedRoles + ' \\u540d\\u5973\\u4ec6\\u7684\\u767b\\u8bb0\\u8eab\\u4efd')
          } catch (errRepair2) {}
        })
      } catch (errAdopt) {}"""
if need(s, old_adopt, 'adopt block'):
    s = s.replace(old_adopt, new_adopt, 1)
else:
    ok = False

# mkdiag: only real maids, safe isNoAi, show role
old_filter = "          if (k.indexOf('maid') >= 0) maids.push(e)"
if need(s, old_filter, 'diag filter'):
    s = s.replace(old_filter, "          if (k === maidId) maids.push(e)", 1)
else:
    ok = False

old_noai = "              (m.isNoAi() ? 'on' : 'off') +"
new_noai = "              (function () {\n                try {\n                  return m.isNoAi() ? 'on' : 'off'\n                } catch (eAi) {\n                  return '?'\n                }\n              })() +"
if need(s, old_noai, 'diag noAi'):
    s = s.replace(old_noai, new_noai, 1)
else:
    ok = False

old_owner = """              's owner=' +
              (own ? String(own.name) : 'null')"""
new_owner = """              's owner=' +
              (own ? String(own.name) : 'null') +
              ' role=' +
              String(d.getString('mkRole'))"""
if need(s, old_owner, 'diag owner'):
    s = s.replace(old_owner, new_owner, 1)
else:
    ok = False

if ok:
    write(p, s)
    print('patched', p)
else:
    print('ABORT squad_combo.js')
    sys.exit(1)

# ---------- squad_support.js ----------
p2 = BASE + 'squad_support.js'
s2 = read(p2)
old_q = "      global.mkQuestMark(owner, 'sight')"
if old_q in s2:
    s2 = s2.replace(old_q, "      if (global.mkQuestMark) global.mkQuestMark(owner, 'sight')", 1)
    write(p2, s2)
    print('patched', p2)
else:
    print('MISS: mkQuestMark guard')
    sys.exit(2)
