import io, json, re, zipfile

OUT = r'C:\Users\belfry\workspaceRE\mc-anime\tools\out_skills3.md'
EF = r'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\mods\epic-fight-20.14.17-mc1.20.1-forge.jar'
WOM = r'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\mods\WeaponsOfMiracles-2.0.171-mc1.20.1-forge.jar'

lines = []


def load(z, ns, lang):
    try:
        return json.loads(z.read('assets/%s/lang/%s.json' % (ns, lang)).decode('utf-8-sig'))
    except KeyError:
        return {}


ze = zipfile.ZipFile(EF)
ef_en = load(ze, 'epicfight', 'en_us')
ef_zh = load(ze, 'epicfight', 'zh_cn')

lines.append('## EpicFight 技能（%d 个）\n' % len(
    [k for k in ef_en if re.match(r'^skill\.epicfight\.[a-z0-9_]+$', k)]))
lines.append('| id | 英文名 | 中文名 | 效果 |')
lines.append('| --- | --- | --- | --- |')
for k in sorted(ef_en):
    m = re.match(r'^skill\.epicfight\.([a-z0-9_]+)$', k)
    if not m:
        continue
    sid = m.group(1)
    base = 'skill.epicfight.' + sid
    name_en = ef_en.get(base, sid)
    name_zh = ef_zh.get(base, '')
    d_en = ef_en.get(base + '.tooltip', '') or ef_en.get(base + '.description', '')
    d_zh = ef_zh.get(base + '.tooltip', '') or ef_zh.get(base + '.description', '')
    lines.append('| %s | %s | %s | %s |' % (sid, name_en, name_zh, (d_zh or d_en).replace('\n', ' ')))
lines.append('')

# 槽位/类别
lines.append('## 技能槽位与武器类别\n')
for k in sorted(ef_zh):
    if k.startswith('epicfight.skill_slot.') or k.startswith('epicfight.skill_category.') or k.startswith('epicfight.weapon_category.'):
        lines.append('- `%s` = %s' % (k, ef_zh[k]))
lines.append('')

# 技能书物品与获取
lines.append('## 技能书相关\n')
for k in sorted(ef_en):
    if 'skillbook' in k.lower():
        lines.append('- `%s` EN=%s ZH=%s' % (k, ef_en[k], ef_zh.get(k, '')))
sl = [n for n in ze.namelist() if 'skillbook' in n.lower() or 'loot' in n.lower()]
lines.append('\n- 含 skillbook/loot 的资源条目 %d 个，示例：%s' % (len(sl), ', '.join(sl[:12])))
lines.append('')

# WoM
zw = zipfile.ZipFile(WOM)
w_en = load(zw, 'wom', 'en_us')
w_zh = load(zw, 'wom', 'zh_cn')
skills = sorted({k[:-8] for k in w_en if k.startswith('skill.wom.') and k.endswith('.tooltip')})
lines.append('## WoM 技能（%d 个）\n' % len(skills))
lines.append('| id | 名称 | 效果 |')
lines.append('| --- | --- | --- |')
for k in skills:
    nm = w_zh.get(k, '') or w_en.get(k, '')
    tp = w_zh.get(k + '.tooltip', '') or w_en.get(k + '.tooltip', '')
    lines.append('| %s | %s | %s |' % (k.replace('skill.wom.', ''), nm, tp.replace('\n', ' ')))
lines.append('')

# WoM 物品名 + 描述（可能包含技能说明）
lines.append('## WoM 物品（名称 + 描述）\n')
for k in sorted(w_en):
    if k.startswith('item.wom.'):
        lines.append('- `%s` = %s / 中文: %s' % (k, w_en[k], w_zh.get(k, '')))
lines.append('')

io.open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
print('written', OUT, 'lines', len(lines))
