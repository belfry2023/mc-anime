# -*- coding: utf-8 -*-
import io, re
p = 'game/.minecraft/config/touhou_little_maid-common.toml'
s = io.open(p, encoding='utf-8-sig').read()
for k, v in [('GlobalMaidShowChatBubble', 'false'), ('GlobalMaidSoundFrequency', '10'), ('InvulnerableParticleEffect', 'true')]:
    s2 = re.sub(r'(?m)^(\s*)' + k + r'\s*=\s*[^\r\n]*', lambda m: m.group(1) + k + ' = ' + v, s, count=1)
    print(('SET ' if s2 != s else 'MISS ') + k + ' = ' + v)
    s = s2
io.open(p, 'w', encoding='utf-8-sig', newline='\n').write(s)
