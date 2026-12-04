# -*- coding: utf-8 -*-
import io
import re

P = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(P, encoding='utf-8', newline='').read()

SEC = u'\u00a7'
pat_before_plus = re.compile(u'(?<![A-Za-z0-9_\'\"])\u00a7([0-9a-fk-or])(?=[ \t]*\\+)')
s = pat_before_plus.sub(lambda m: u"'" + SEC + m.group(1) + u"'", s)

pat_before_paren = re.compile(u'(?<![A-Za-z0-9_\'\"])\u00a7([0-9a-fk-or])(?=[ \t]*\\))')
s = pat_before_paren.sub(lambda m: u"'" + SEC + m.group(1) + u"'", s)

s = s.replace(u"mkSay(p, S7 + '", u"mkSay(p, '" + SEC + u"7' + '")

io.open(P, 'w', encoding='utf-8', newline='\n').write(s)
print('fixed coop patch quotes')
