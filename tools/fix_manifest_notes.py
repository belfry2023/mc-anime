# -*- coding: utf-8 -*-
"""重写本地更新清单里的说明文字（修掉 GBK 乱码），输出 UTF-8 无 BOM JSON。"""
import json, io, os, sys

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = os.path.join(root, 'dist', 'update', 'mc-anime-update.json')
with io.open(src, 'r', encoding='utf-8') as f:
    m = json.load(f)

m['notes'] = ('启动器新增精简 JDK 检测：一启动就闪退、不生成 logs 的机器会直接提示用完整版 jdk 覆盖；'
              '更新器支持内容包（模组包自动下载），载具未装会自动补。')
m['cumulative'] = True

packs = m.get('modpacks') or []
for p in packs:
    if p.get('id') == 'vehicles':
        p['title'] = '载具内容包（卓越前线 + Frontline Combat Pack）'
        p['notes'] = ('坦克/装甲车/攻击机/直升机/快艇与舰炮。装好后在创造模式物品栏'
                      '「卓越前线：载具」分类里拿集装箱，或用载具组装台 + 蓝图。')

out = os.path.join(root, 'dist', 'update', 'mc-anime-update.json')
with io.open(out, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(m, f, ensure_ascii=False, indent=2)

print('build   =', m['build'])
print('patch   =', m['patch'], m.get('patch_bytes'))
print('notes   =', m['notes'])
for p in packs:
    print('modpack =', p['id'], p['version'], p['file'], p['bytes'])
    print('          ', p['title'], '/', p['notes'])
print('bytes   =', os.path.getsize(out))
