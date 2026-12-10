import io

p = 'tools/_pub_keys.ps1'
s = io.open(p, encoding='utf-8-sig').read()
io.open(p, 'w', encoding='utf-8-sig', newline='\r\n').write(s)
print('BOM restored, bytes =', len(io.open(p, 'rb').read()))
