import zipfile, json, io
jar = r'game\.minecraft\mods\contract-blade-forge-1.20.1-1.2.1hotfix.jar'
z = zipfile.ZipFile(jar)
names = z.namelist()
print('entries:', len(names))
langs = [n for n in names if n.startswith('assets/') and ('lang/' in n)]
print('langs:', langs)
for n in langs[:2]:
    data = z.read(n).decode('utf-8', 'replace')
    try:
        obj = json.loads(data)
    except Exception as e:
        print('parse fail', e); continue
    print('----', n, len(obj))
    for k, v in list(obj.items())[:60]:
        print(' ', k, '=', v)
