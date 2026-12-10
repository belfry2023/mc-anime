# -*- coding: utf-8 -*-
"""让整套键位远离 F（F 是史诗战斗的战斗/普通模式切换，任何含 F 的组合都会误切模式）"""
import io, re

p = r"C:\Users\belfry\workspaceRE\mc-anime\tools\_gen_keymap.py"
s = io.open(p, encoding="utf-8").read()
orig = s

# 1) 载具自由视角：Alt+F -> Alt+,
s = s.replace(
    '    ("key.superbwarfare.free_camera", "key.keyboard.f:ALT", "载具自由视角挪到 Alt+F"),',
    '    ("key.superbwarfare.free_camera", "key.keyboard.comma:ALT", "F 是史诗战斗的战斗/普通模式切换，任何含 F 的组合都会误切模式 → 自由视角挪到 Alt+,"),'
)

# 2) 光影开关：Alt+L 与「成就界面」冲突，且光影是次要功能 → 解除
s = s.replace(
    '    ("iris.keybind.toggleShaders", "key.keyboard.l:ALT", "光影开关挪到 Alt+L（K 留给技能界面）"),',
    '    ("iris.keybind.toggleShaders", "key.keyboard.unknown", "光影是次要功能；且 Alt+L 与原版成就界面冲突，直接解除（要开光影进视频设置）"),'
)

# 3) 固定史诗战斗的模式切换，并加「不许含 F」的兜底校验
anchor = 'MARK_A = "# ---- 统一键位（战斗键优先，面板/设置类移到 Alt+，极少用的直接解除）----"'
pin = '''# 史诗战斗的「战斗/普通模式切换」固定为 F：F 不能出现在任何组合里，
# 否则按 Alt+F 这类组合会顺带触发 F，直接退出战斗模式。
MAP.append(("key.epicfight.switch_mode", "key.keyboard.f", "史诗战斗·战斗/普通模式切换（固定 F，其他键位全部避开 F）"))

def _guard_no_f(rows):
    bad = []
    for name, val, why in rows:
        if name == 'key.epicfight.switch_mode':
            continue
        if not val or val.endswith('unknown'):
            continue
        key = val.split(':')[0]
        mods = val.split(':')[1:]
        total = key + ''.join(mods)
        if 'f' in total.lower() or 'F' in mods:
            bad.append((name, val))
    return bad

_BAD = _guard_no_f(MAP)
if _BAD:
    raise SystemExit('键位方案里仍有含 F 的绑定（会导致史诗战斗误切模式）：' + repr(_BAD))

''' + anchor
s = s.replace(anchor, pin, 1)

# 4) 文档硬编码行同步
reps = [
    ('| 自由视角 | Alt+F |', '| 自由视角 | Alt+, |'),
    ('| 光影开关 | Alt+L |', '| 光影开关 | 已解除（视频设置里开） |'),
    ('  载具：X 上下车   N 射击模式   Alt+H 引擎   Alt+F 自由视角',
     '  载具：X 上下车   N 射击模式   Alt+H 引擎   Alt+, 自由视角'),
]
for a, b in reps:
    if a in s:
        s = s.replace(a, b, 1)
    else:
        print('  [warn] 未找到文档行：' + a)

# 5) 文档里加一段「为什么没有 F」的说明（插在「被解除的键」之前）
marker = '## 被解除的键（用不到、或抢了常用键）'
note = '''## 为什么整张表都没有 F

F 是**史诗战斗（EpicFight）的战斗/普通模式切换**。只要一个组合里带 F（比如以前的 Alt+F 载具自由视角），按下它就会顺带触发 F，角色立刻退出战斗模式——战斗中误触非常致命。
所以本包的所有键位都避开了 F，F 单独保留给「切战斗模式」。如果你自己改键，也请避开 F。

''' + marker
if '## 为什么整张表都没有 F' not in s:
    s = s.replace(marker, note, 1)

if s == orig:
    raise SystemExit('没有任何改动，检查锚点')

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print('generator patched')
