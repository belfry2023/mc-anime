# -*- coding: utf-8 -*-
"""把视觉相关的降级全部恢复成高质量（保留纯 CPU 侧优化）。"""
import io, os, re

ROOT = 'game/.minecraft/'
rep = []

def load(p):
    return io.open(p, encoding='utf-8-sig').read()

def save(p, s):
    io.open(p, 'w', encoding='utf-8-sig', newline='\n').write(s)

def set_kv(p, key, value):
    if not os.path.exists(p):
        rep.append('SKIP(no file) ' + p); return
    s = load(p)
    pat = re.compile(r'^(\s*)' + re.escape(key) + r'\s*=\s*[^\r\n]*', re.M)
    if not pat.search(s):
        rep.append('SKIP(no key) ' + os.path.basename(p) + ' ' + key); return
    s2 = pat.sub(lambda m: m.group(1) + key + ' = ' + value, s, count=1)
    if s2 != s:
        save(p, s2); rep.append('SET ' + os.path.basename(p) + ' ' + key + ' = ' + value)

# 1) options.txt 恢复高画质
opt = ROOT + 'options.txt'
s = load(opt)
for k, v in [('entityShadows', 'true'), ('renderDistance', '12'), ('simulationDistance', '12'),
             ('entityDistanceScaling', '1.0'), ('graphicsMode', '1')]:
    s2 = re.sub(r'(?m)^' + k + r':[^\r\n]*', k + ':' + v, s, count=1)
    if s2 != s:
        rep.append('SET options.txt ' + k + ' = ' + v)
        s = s2
save(opt, s)

# 2) TACZ 渲染全开
tacz = ROOT + 'config/tacz-client.toml'
for k, v in [('RenderMuzzleSmoke', 'true'), ('HitExtraParticleEnable', 'true'),
             ('HitParticleMaxDistance', '64'), ('BulletHoleParticleLife', '400'),
             ('EnableScopeThermal', 'true'), ('GunLodRenderDistance', '0'),
             ('TargetRenderDistance', '128')]:
    set_kv(tacz, k, v)

# 3) EpicFight 视觉全开
ef = ROOT + 'config/epicfight-client.toml'
for k, v in [('blood_effects', 'true'), ('ground_slams', 'true')]:
    set_kv(ef, k, v)

# 4) TLM 女仆表现全开
tlm = ROOT + 'config/touhou_little_maid-common.toml'
for k, v in [('GlobalMaidSoundFrequency', '100'), ('GlobalMaidShowChatBubble', 'true'),
             ('InvulnerableParticleEffect', 'true')]:
    set_kv(tlm, k, v)

# 5) combat_fx：恢复逐点环/线（视觉更好），音效仍用 playSound API（无视觉损失）
p = 'game/.minecraft/kubejs/server_scripts/combat_fx.js'
s = io.open(p, encoding='utf-8').read()
old = """  // 性能：环/线以前是按点逐个发包（一次施法 15~38 个包），现在合成一次大范围发包
  function ring(level, type, pos, radius, count) {
    dot(level, type, pos, count, radius * 0.5)
  }
  function line(level, type, a, b) {
    var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2
    var len = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
    var steps = Math.max(2, Math.min(22, Math.ceil(len / 1.2)))
    dot(level, type, [mx, my, mz], steps, Math.max(0.6, len * 0.28))
  }"""
new = """  // 视觉优先：环/线按点精确发射（形状更漂亮，代价是包多几个）
  function ring(level, type, pos, radius, count, phase) {
    for (var n = 0; n < count; n++) {
      var a = (2 * Math.PI * n) / count + (phase || 0)
      dot(level, type, [pos[0] + Math.cos(a) * radius, pos[1], pos[2] + Math.sin(a) * radius], 1, 0)
    }
  }
  function line(level, type, a, b) {
    var steps = Math.max(2, Math.min(22, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 1.2)))
    for (var i = 0; i <= steps; i++)
      dot(
        level,
        type,
        [
          a[0] + ((b[0] - a[0]) * i) / steps,
          a[1] + ((b[1] - a[1]) * i) / steps,
          a[2] + ((b[2] - a[2]) * i) / steps
        ],
        1,
        0
      )
  }"""
if old in s:
    s = s.replace(old, new, 1)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
    rep.append('RESTORE combat_fx ring/line point-precise')
else:
    rep.append('MISS combat_fx ring/line block')

print('\n'.join(rep))
