# -*- coding: utf-8 -*-
"""把剧本文案里「右键」的说法改成键盘优先（J / Shift+J / 数字键）。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(p, encoding='utf-8').read()

pairs = [
    # 第一幕点灯
    ("把四盏灯点亮（走过去，右键那盏灯）",
     "把四盏灯点亮（走过去，按 J 点亮最近的那盏；有鼠标右键也行）"),
    # 拿到名字簿
    ("\u00a77拿着簿子——\u00a7f右键\u00a77＝合上簿子（不划）；\u00a7f潜行+右键\u00a77＝落笔，划掉离你最近的村民。",
     "\u00a77拿着簿子——\u00a7f按 J\u00a77＝合上簿子（不划）；\u00a7fShift+J\u00a77＝落笔，划掉离你最近的村民。"),
    ("\u00a77（簿子在你物品栏里。对着空气右键也行。）",
     "\u00a77（簿子在你物品栏里。没有鼠标也能玩：J / Shift+J。）"),
    # 结局
    ("走到四块碑前，右键选择你的结局",
     "走到四块碑前，按 J 选你站得最近的那一块（右键也行）"),
    ("\u00a77右键其中一块，就是你的答案。",
     "\u00a77按 J 选你站得最近的那一块，就是你的答案。"),
    # 结局后的提示
    ("（刻痕 ' + mkNum(p, 'loops') + ' 道。用 /mkstart 重新开始。）",
     "（刻痕 ' + mkNum(p, 'loops') + ' 道。世界会记得这一次。）"),
]

for old, new in pairs:
    if old in s:
        s = s.replace(old, new)
        print('replaced:', old[:24])
    else:
        print('SKIP (not found):', old[:24])

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('done')
