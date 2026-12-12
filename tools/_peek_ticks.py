# -*- coding: utf-8 -*-
import io, os
targets = {
 'gamerules.js': 43, 'irons_guard.js': 81, 'tacz_zoom.js': 46, 'squad_support.js': 596,
 'build.js': 150, 'undo.js': 213, 'army.js': 326, 'maid_build.js': 219, 'hammer_burst.js': 184,
}
base = 'game/.minecraft/kubejs/server_scripts'
for f, ln in targets.items():
    p = os.path.join(base, f)
    with io.open(p, 'r', encoding='utf-8', errors='replace') as fh:
        lines = fh.read().split('\n')
    print('===== %s @%d =====' % (f, ln))
    for i in range(ln - 1, min(ln + 9, len(lines))):
        print('  %d| %s' % (i + 1, lines[i][:140]))
