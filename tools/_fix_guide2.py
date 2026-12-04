# -*- coding: utf-8 -*-
"""把 story.js 中「引号外的裸 §x」统一包成 '§x'。"""
import io
import re

P = 'game/.minecraft/kubejs/server_scripts/story.js'
SEC = u'\u00a7'
s = io.open(P, encoding='utf-8', newline='').read()

out_lines = []
fixed = 0
for line in s.split('\n'):
    new = line
    # 逐字符扫描：不在引号内的 §x 需要加引号
    res = []
    i = 0
    quote = None
    while i < len(new):
        ch = new[i]
        if quote:
            if ch == quote:
                quote = None
            res.append(ch)
            i += 1
            continue
        if ch in ('"', u"'"):
            quote = ch
            res.append(ch)
            i += 1
            continue
        if ch == SEC:
            j = i + 1
            while j < len(new) and (new[j].isalnum() or new[j] == SEC):
                j += 1
            res.append(u"'" + new[i:j] + u"'")
            fixed += 1
            i = j
            continue
        res.append(ch)
        i += 1
    out_lines.append(''.join(res))

s = '\n'.join(out_lines)
s = s.replace(u"'' + ", u'')
s = s.replace(u" + ''", u'')
io.open(P, 'w', encoding='utf-8', newline='\n').write(s)
print('wrapped =', fixed)
