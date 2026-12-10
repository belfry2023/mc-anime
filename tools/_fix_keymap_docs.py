import io

p = 'tools/_gen_keymap.py'
s = io.open(p, encoding='utf-8').read()

pairs = [
    ("  枪械：Alt+H 检视   Alt+N 变焦   Alt+T 枪械配置   Alt+R 卸弹",
     "  枪械：H 检视   O 交互/装弹匣   Alt+N 变焦   Alt+T 枪械配置   Alt+R 卸弹"),
    ("| 引擎开关 | H |", "| 引擎开关 | Alt+H |"),
    ("| 检视 | Alt+H |", "| 检视 | H |\n| 交互 / 装弹匣 | O |"),
    ("| 光影开关 | Alt+L |", "| 光影开关 | Alt+L |\n| 光影包选择 | （已解除） |"),
]
for a, b in pairs:
    if a not in s:
        print('MISS:', a[:40])
        continue
    s = s.replace(a, b)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('doc lines patched')

# 校验关键行
for line in s.splitlines():
    if '检视' in line or '交互 / 装弹匣' in line or '引擎开关' in line or '光影包选择' in line:
        print('  |', line.strip())
