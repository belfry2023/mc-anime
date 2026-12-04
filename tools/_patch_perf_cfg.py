# -*- coding: utf-8 -*-
"""配置层性能调优（只改确定存在、只影响表现、不影响玩法的键）。"""
import io, os, re

ROOT = 'game/.minecraft/'

def load(p):
    return io.open(p, encoding='utf-8-sig').read()

def save(p, s):
    io.open(p, 'w', encoding='utf-8-sig', newline='\n').write(s)

report = []

def set_kv(p, key, value, section=None):
    if not os.path.exists(p):
        report.append('SKIP (no file) ' + p)
        return
    s = load(p)
    pat = re.compile(r'^(\s*)' + re.escape(key) + r'\s*=\s*[^\r\n]*', re.M)
    if not pat.search(s):
        report.append('SKIP (no key) ' + os.path.basename(p) + ' ' + key)
        return
    s2 = pat.sub(lambda m: m.group(1) + key + ' = ' + value, s, count=1)
    if s2 != s:
        save(p, s2)
        report.append('SET  ' + os.path.basename(p) + ' ' + key + ' = ' + value)

# 1) options.txt：渲染距离/模拟距离/实体距离/阴影/画质
opt = ROOT + 'options.txt'
for k, v in [('renderDistance', '10'), ('simulationDistance', '8'),
             ('entityDistanceScaling', '0.75'), ('entityShadows', 'false'),
             ('graphicsMode', '0')]:
    set_kv(opt, k, v)

# 2) TACZ 客户端渲染
tacz = ROOT + 'config/tacz-client.toml'
for k, v in [('RenderMuzzleSmoke', 'false'), ('HitExtraParticleEnable', 'false'),
             ('HitParticleMaxDistance', '24'), ('BulletHoleParticleLife', '120'),
             ('EnableScopeThermal', 'false'), ('GunLodRenderDistance', '48'),
             ('TargetRenderDistance', '64')]:
    set_kv(tacz, k, v)

# 3) EpicFight 客户端视觉
ef = ROOT + 'config/epicfight-client.toml'
for k, v in [('blood_effects', 'false'), ('ground_slams', 'false')]:
    set_kv(ef, k, v)

# 4) TLM 女仆：说话频率/气泡/无敌粒子
tlm = ROOT + 'config/touhou_little_maid-common.toml'
for k, v in [('GlobalMaidSoundFrequency', '30'), ('GlobalMaidShowChatBubble', 'false'),
             ('InvulnerableParticleEffect', 'false')]:
    set_kv(tlm, k, v)

print('\n'.join(report))
