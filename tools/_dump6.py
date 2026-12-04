# -*- coding: utf-8 -*-
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
lines = io.open(P, encoding='utf-8', newline='').read().split('\n')
out = []
for i, l in enumerate(lines):
    if l.startswith('function mkSpawnNpcs') or l.startswith('function mkPointAt') or l.startswith('function mkNearestNpc') or l.startswith('function mkSpawnAt'):
        for j in range(i, min(i + 34, len(lines))):
            out.append('%4d| %s' % (j + 1, lines[j].rstrip('\r')))
            if j > i and lines[j].startswith('}'):
                break
        out.append('')
io.open('tools/_dump6.txt', 'w', encoding='utf-8').write('\n'.join(out))
print('ok')
