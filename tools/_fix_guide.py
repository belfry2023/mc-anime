# -*- coding: utf-8 -*-
import io
import re

P = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(P, encoding='utf-8', newline='').read()
SEC = u'\u00a7'

s = s.replace(u'if (!s) return ' + SEC + u'8', u"if (!s) return ''")

# 找出所有「裸」的 §：前面不是引号、后面跟 + ) 或行尾
bad = []
for i, line in enumerate(s.split('\n')):
    for m in re.finditer(u'(?<![A-Za-z0-9_\'"])' + SEC, line):
        before = line[max(0, m.start() - 12):m.start()]
        head = line[:m.start()]
        # 判断是否在引号内
        if head.count(u"'") % 2 == 1 or head.count(u'"') % 2 == 1:
            continue
        bad.append((i + 1, line.strip()[:80]))

for b in bad:
    print(b)

io.open(P, 'w', encoding='utf-8', newline='\n').write(s)
print('bare count =', len(bad))
