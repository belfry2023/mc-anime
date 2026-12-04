# -*- coding: utf-8 -*-
import io

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()

old = "      if (p.isShiftKeyDown() && p.distanceToEntity(m) <= 4) d.putInt('mkRevive', d.getInt('mkRevive') + 5)"
new = """      var sneaking = false
      try {
        sneaking = p.isShiftKeyDown() || p.isCrouching()
      } catch (err) {
        sneaking = p.isShiftKeyDown()
      }
      if (sneaking && p.distanceToEntity(m) <= 6) d.putInt('mkRevive', d.getInt('mkRevive') + 5)"""

if old not in s:
    raise SystemExit('SHIFT MARKER NOT FOUND')
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('shift detection hardened')
