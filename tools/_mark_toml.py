# -*- coding: utf-8 -*-
"""给两个 toml 顶部加一行注释标记，使它们相对 anchor 产生 diff（从而进入增量补丁）。"""
import io, os

files = [
    'game/.minecraft/config/tacz-client.toml',
    'game/.minecraft/config/epicfight-client.toml',
]
MARK = '# mc-anime: 配置文件保持无 BOM（Forge TOML 解析器不接受 BOM）\n'

for p in files:
    b = open(p, 'rb').read()
    if b.startswith(b'\xef\xbb\xbf'):
        b = b[3:]
    s = b.decode('utf-8')
    if MARK in s:
        print('SKIP already marked: ' + p)
        continue
    s = MARK + s.lstrip('\n')
    open(p, 'wb').write(s.encode('utf-8'))
    print('MARKED ' + p + ' (' + str(len(s.encode('utf-8'))) + ' bytes)')

# 同步到 payload 并做 TOML 解析校验
try:
    import tomllib
    for p in files:
        tomllib.load(open(p, 'rb'))
        print('toml OK ' + p)
        dst = 'dist/release/payload/' + p
        if os.path.isdir(os.path.dirname(dst)):
            open(dst, 'wb').write(open(p, 'rb').read())
            print('  synced payload')
except ImportError:
    print('no tomllib')
