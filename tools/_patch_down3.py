import io, sys

BASE = 'game/.minecraft/kubejs/server_scripts/'
p = BASE + 'squad_combo.js'
s = io.open(p, encoding='utf-8').read()

def rep(old, new, name, count=1):
    global s
    if old not in s:
        print('MISS:', name)
        sys.exit(1)
    s = s.replace(old, new, count)
    print('ok:', name)

# 1) widen isSquadMaid: any player-owned maid counts
old = """    } catch (errR1) {}
    return false
  }"""
new = """    } catch (errR1) {}
    // safety net: any maid owned by a player is treated as a squad maid
    try {
      var ow = e.getOwner()
      if (ow && ow.isPlayer && ow.isPlayer()) return true
    } catch (errR2) {}
    return false
  }"""
rep(old, new, 'isSquadMaid owner fallback')

# 2) repairRoles: roster pass already exists; add model-based scan fallback
old2 = """        } catch (errRep) {}
      })
    } catch (errRepair) {}
    return fixed
  }"""
new2 = """        } catch (errRep) {}
      })
    } catch (errRepair) {}
    // second pass: owned maids near the player that are missing mkRole
    try {
      var MODEL_ROLE = {
        'geckolib:winefox_saint': 'saint',
        'geckolib:sta': 'star',
        'geckolib:zhiban_new_year': 'fox',
        'geckolib:winefox_magical': 'magic'
      }
      j.area(p, p.x, p.y, p.z, 64).forEach(function (e) {
        try {
          if (String(e.type) !== maidId) return
          if (String(e.persistentData.getString('mkRole')) !== '') return
          var uu = String(e.getOwnerUUID())
          if (uu !== String(p.uuid)) return
          var model = String(e.getModelId ? e.getModelId() : '')
          var role = MODEL_ROLE[model]
          if (!role) return
          e.persistentData.putString('mkRole', role)
          e.addTag('mk_role_' + role)
          fixed++
        } catch (errScanOne) {}
      })
    } catch (errScan) {}
    return fixed
  }"""
rep(old2, new2, 'repairRoles model scan')

# 3) name fallbacks where names[s.roleOf(...)] may be undefined
s = s.replace("names[s.roleOf(m)] + ' ", "MAIDNAME(m) + ' ")
s = s.replace("names[s.roleOf(e)] + ' is badly hurt", "MAIDNAME(e) + ' is badly hurt")

# define MAIDNAME next to isSquadMaid
old3 = """  // legacy maids created before mkRole existed: rebuild role from the roster"""
new3 = """  function MAIDNAME(e) {
    try {
      var n = names[s.roleOf(e)]
      if (n) return n
    } catch (errName) {}
    return '\\u5973\\u4ec6'
  }
  // legacy maids created before mkRole existed: rebuild role from the roster"""
rep(old3, new3, 'MAIDNAME helper')

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('saved', p)
