import io, json, os, zipfile, collections

MODS = r'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\mods'
OUT = r'C:\Users\belfry\workspaceRE\mc-anime\tools\out_skills.txt'


def load_lang(jar, lang):
    with zipfile.ZipFile(jar) as z:
        name = 'assets/%s/lang/%s.json' % (lang[0], lang[1])
        try:
            raw = z.read(name)
        except KeyError:
            return {}
        return json.loads(raw.decode('utf-8-sig'))


def find(namespace, pattern):
    for f in os.listdir(MODS):
        if f.endswith('.jar') and pattern.lower() in f.lower():
            return os.path.join(MODS, f)
    return None


def dump(title, jar, ns, key_filters):
    lines = ['', '=' * 70, title, '=' * 70, 'jar: %s' % (os.path.basename(jar) if jar else 'NOT FOUND')]
    if not jar:
        lines.append('(jar not found)')
        return lines
    en = load_lang(jar, (ns, 'en_us'))
    zh = load_lang(jar, (ns, 'zh_cn'))
    lines.append('en_us keys=%d  zh_cn keys=%d' % (len(en), len(zh)))
    keys = []
    for k in sorted(set(list(en.keys()) + list(zh.keys()))):
        kl = k.lower()
        for f in key_filters:
            if f in kl:
                keys.append(k)
                break
    lines.append('matched keys=%d' % len(keys))
    for k in keys:
        lines.append('- %s' % k)
        lines.append('    EN: %s' % en.get(k, '<none>').replace('\n', ' | '))
        lines.append('    ZH: %s' % zh.get(k, '<none>').replace('\n', ' | '))
    return lines


lines = []
ef = find('epicfight', 'epic-fight')
lines += dump('EPICFIGHT', ef, 'epicfight', ['skill.', 'skillbook', 'weapon_innate', 'action.'])

wom = find('wom', 'miracles')
lines += dump('WEAPONS OF MIRACLES (all skill/book/spell keys)', wom, 'wom',
              ['skill', 'book', 'spell', 'tooltip', 'ability', 'miracle'])

io.open(OUT, 'w', encoding='utf-8', newline='\n').write('\n'.join(lines))
print('written', OUT, 'lines', len(lines))
