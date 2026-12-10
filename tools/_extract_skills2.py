import io, json, os, re, zipfile

MODS = r'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\mods'
OUT = r'C:\Users\belfry\workspaceRE\mc-anime\tools\out_skills2.txt'


def load(jar, ns, lang):
    with zipfile.ZipFile(jar) as z:
        n = 'assets/%s/lang/%s.json' % (ns, lang)
        try:
            return json.loads(z.read(n).decode('utf-8-sig'))
        except KeyError:
            return {}


def jar_of(pat):
    for f in os.listdir(MODS):
        if f.endswith('.jar') and f.lower().startswith(pat):
            return os.path.join(MODS, f)


lines = []

def section(title):
    lines.extend(['', '#' * 60, '# ' + title, '#' * 60])

# ---------- EpicFight ----------
ef = jar_of('epic-fight-20')
en = load(ef, 'epicfight', 'en_us')
zh = load(ef, 'epicfight', 'zh_cn')
section('EPICFIGHT SKILLS')
ids = sorted({m.group(1) for k in en for m in [re.match(r'^skill\.epicfight\.([a-z0-9_]+)$', k)] if m})
for sid in ids:
    base = 'skill.epicfight.' + sid
    name_en = en.get(base + '.name') or en.get(base) or sid
    name_zh = zh.get(base + '.name') or zh.get(base) or ''
    desc_en = en.get(base + '.tooltip') or en.get(base + '.description') or ''
    desc_zh = zh.get(base + '.tooltip') or zh.get(base + '.description') or ''
    lines.append('* %s' % sid)
    lines.append('  nEN: %s' % name_en)
    lines.append('  nZH: %s' % name_zh)
    lines.append('  dEN: %s' % desc_en.replace('\n', ' | '))
    lines.append('  dZH: %s' % desc_zh.replace('\n', ' | '))
    for suffix in ('tooltip', 'description', 'advanced_description'):
        for k in (base + '.tooltip', base + '.description'):
            pass
for k in sorted(en):
    if k.startswith('skill.epicfight.') and not re.match(r'^skill\.epicfight\.[a-z0-9_]+(\.name|\.tooltip|\.description)$', k):
        lines.append('  [extra] %s = %s / %s' % (k, en[k], zh.get(k, '')))

# ---------- Weapons of Miracles ----------
wom = jar_of('weapons')
wen = load(wom, 'wom', 'en_us')
wzh = load(wom, 'wom', 'zh_cn')
section('WEAPONS OF MIRACLES  en_keys=%d zh_keys=%d' % (len(wen), len(wzh)))
for k in sorted(wen):
    v = str(wen[k])
    if any(s in k.lower() for s in ('skill', 'book', 'spell', 'miracle', 'ability')):
        lines.append('* %s' % k)
        lines.append('  EN: %s' % v.replace('\n', ' | '))
        lines.append('  ZH: %s' % str(wzh.get(k, '')).replace('\n', ' | '))

io.open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
print('written', OUT, 'lines', len(lines))
