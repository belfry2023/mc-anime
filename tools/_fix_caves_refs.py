import io

p1 = 'tools/_pub_caves.ps1'
s = io.open(p1, encoding='utf-8-sig').read()
s = s.replace("foreach ($c in @('alexscaves-common.toml', 'alexscaves-client.toml', 'citadel-common.toml'))",
              "foreach ($c in @('alexscaves-client.toml', 'alexscaves-general.toml', 'citadel-common.toml'))")
s = s.replace("foreach ($c in @('alexscaves-common.toml', 'alexscaves-client.toml')) {",
              "foreach ($c in @('alexscaves-client.toml', 'alexscaves-general.toml', 'citadel-common.toml')) {")
io.open(p1, 'w', encoding='utf-8-sig', newline='\r\n').write(s)

p2 = 'tools/_modpack_manifest.py'
s = io.open(p2, encoding='utf-8-sig').read()
s = s.replace('for extra in ("game/.minecraft/config/alexscaves-common.toml", "game/.minecraft/config/alexscaves-client.toml"):',
              'for extra in ("game/.minecraft/config/alexscaves-client.toml", "game/.minecraft/config/alexscaves-general.toml", "game/.minecraft/config/citadel-common.toml"):')
io.open(p2, 'w', encoding='utf-8-sig', newline='\r\n').write(s)
print('patched')
