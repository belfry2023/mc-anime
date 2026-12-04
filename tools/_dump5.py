# -*- coding: utf-8 -*-
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()
lines = src.split('\n')
out = []


def dump_at(text, before, after, tag):
    a = src.index(text)
    la = len(src[:a].split('\n'))
    out.append('===== %s =====' % tag)
    for i in range(la - 1 - before, la - 1 + after):
        if 0 <= i < len(lines):
            out.append('%4d| %s' % (i + 1, lines[i].rstrip('\r')))


dump_at(u"simple('mkwhere'", 3, 16, 'mkwhere')
dump_at(u'ServerEvents.tick(function (event) {', 0, 26, 'tick')
dump_at(u"simple('mkstory'", 3, 14, 'mkstory')

io.open('tools/_dump5.txt', 'w', encoding='utf-8').write('\n'.join(out))
print('ok')
