import io

p = r"C:\Users\belfry\workspaceRE\mc-anime\tools\统一键位.ps1"
s = io.open(p, encoding='utf-8-sig').read()

s = s.replace("@{ n = 'key.iris.keybind.toggleShaders';        k = 'key.keyboard.l'; m = 'ALT';    why = '光影开关挪到 Alt+L（K 留给技能界面）' },",
              "@{ n = 'iris.keybind.toggleShaders';            k = 'key.keyboard.l'; m = 'ALT';    why = '光影开关挪到 Alt+L（K 留给技能界面）' },\n  @{ n = 'key.tacz.interact.desc';                k = 'key.keyboard.o'; m = 'ALT';    why = 'O 键与光影包选择冲突' },")
assert 'iris.keybind.toggleShaders' in s
io.open(p, 'w', encoding='utf-8-sig', newline='\r\n').write(s)
print('patched')
