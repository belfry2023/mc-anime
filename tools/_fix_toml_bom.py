# -*- coding: utf-8 -*-
"""扫描并去掉所有 .toml 的 UTF-8 BOM（Nightconfig TOML 解析器不接受 BOM）。"""
import glob, io, os

BOM = b'\xef\xbb\xbf'
roots = [
    'game/.minecraft/config',
    'game/.minecraft/defaultconfigs',
    'game/.minecraft/saves',
    'dist/release/payload/game/.minecraft/config',
    'dist/release/payload/game/.minecraft/defaultconfigs',
    'dist/release/payload/game/.minecraft/saves',
    'dist/mc-anime-client/payload/game/.minecraft/config',
    'dist/mc-anime-client/payload/game/.minecraft/defaultconfigs',
]
fixed = []
for r in roots:
    if not os.path.isdir(r):
        continue
    for p in glob.glob(r + '/**/*.toml', recursive=True):
        with open(p, 'rb') as f:
            b = f.read()
        if b.startswith(BOM):
            with open(p, 'wb') as f:
                f.write(b[3:])
            fixed.append(p)

print('stripped BOM: %d files' % len(fixed))
for p in fixed:
    print('  ' + p)

# 校验关键 toml 可解析
try:
    import tomllib
    bad = []
    for r in roots:
        if not os.path.isdir(r):
            continue
        for p in glob.glob(r + '/**/*.toml', recursive=True):
            try:
                tomllib.load(open(p, 'rb'))
            except Exception as e:
                bad.append((p, str(e)))
    print('toml 校验：%s' % ('全部通过' if not bad else '失败 %d 个' % len(bad)))
    for p, e in bad[:10]:
        print('  BAD %s -> %s' % (p, e))
except ImportError:
    print('no tomllib')
