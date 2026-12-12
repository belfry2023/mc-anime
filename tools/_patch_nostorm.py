# -*- coding: utf-8 -*-
import io, glob

targets = [r'game\.minecraft\config\witherstormmod-common.toml']
targets += glob.glob(r'dist\mc-anime-server\config\witherstormmod-common.toml')
targets += glob.glob(r'dist\**\config\witherstormmod-common.toml')

seen = set()
for p in targets:
    import os
    if p in seen or not os.path.exists(p):
        continue
    seen.add(p)
    with io.open(p, 'r', encoding='utf-8', newline='') as f:
        s = f.read()
    nl = '\r\n' if '\r\n' in s else '\n'
    old = 'autoSpawnWitherStorm = true'
    if old not in s:
        print('skip (already off?): ' + p)
        continue
    s = s.replace(old, 'autoSpawnWitherStorm = false', 1)
    with io.open(p, 'w', encoding='utf-8', newline='') as f:
        f.write(s)
    print('patched: ' + p)
print('done')
