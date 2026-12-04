# -*- coding: utf-8 -*-
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()
lines = src.split('\n')


def line_no(idx):
    return len(src[:idx].split('\n'))


out = []


def dump(tag, start_text, end_text):
    a = src.index(start_text)
    b = src.index(end_text, a + len(start_text))
    la, lb = line_no(a), line_no(b)
    out.append('===== %s (%d-%d) =====' % (tag, la, lb))
    for i in range(la - 1, lb - 1):
        out.append('%4d| %s' % (i + 1, lines[i].rstrip('\r')))


dump('CHAPTERS', u'var MK_CHAPTERS = [', u'function mkChapter(p)')
dump('mkLedger', u'function mkLedger(p, name) {', u'function mkInteract(p) {')
dump('ch2 nodes', u"'ch2_book': {", u"'ch3_graves': {")
dump('mkHud', u'function mkHud(p) {', u'function mkCheckObjective(p) {')

io.open('tools/_dump3.txt', 'w', encoding='utf-8').write('\n'.join(out))
print('ok', len(lines))
