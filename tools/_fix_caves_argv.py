import io

p = 'tools/_pub_caves.ps1'
s = io.open(p, encoding='utf-8-sig').read()
old = "& $py (Join-Path $root 'tools\\_modpack_manifest.py') $mpVer"
new = "& $py (Join-Path $root 'tools\\_modpack_manifest.py') $mpVer 'caves'"
assert old in s, 'anchor not found'
s = s.replace(old, new)
io.open(p, 'w', encoding='utf-8-sig', newline='\r\n').write(s)
print('patched argv')
