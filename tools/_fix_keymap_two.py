import io

p = 'tools/_gen_keymap.py'
lines = io.open(p, encoding='utf-8').read().splitlines()
out = []
for line in lines:
    st = line.strip()
    if st.startswith('("iris.keybind.shaderPackSelection"'):
        out.append('    ("iris.keybind.shaderPackSelection", "key.keyboard.unknown", "光影是次要功能，极少切换光影包，直接解除"),')
    elif st.startswith('("key.superbwarfare.config"'):
        out.append('    ("key.superbwarfare.config", "key.keyboard.o:ALT", "载具配置保持 Alt+O"),')
    else:
        out.append(line)
io.open(p, 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')

# 结构化校验：从 MAP 里解析出最终映射
import ast, re
src = io.open(p, encoding='utf-8').read()
start = src.index('MAP = [')
end = src.index('\n]', start) + 2
block = src[start:end].split('=', 1)[1].strip()
data = ast.literal_eval(block)
d = {n: v for n, v, w in data}
for k in ('key.tacz.inspect.desc', 'key.tacz.interact.desc', 'key.fcp.engine_toggle',
          'iris.keybind.shaderPackSelection', 'iris.keybind.toggleShaders', 'key.superbwarfare.config',
          'key.epicfight.skill_gui', 'key.mekanism.mode'):
    print(k, '=>', d.get(k, '<absent>'))
print('total map entries:', len(data))
