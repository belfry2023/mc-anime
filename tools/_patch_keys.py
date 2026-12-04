# -*- coding: utf-8 -*-
"""键位重新规划：
1) 剧情交互键从 J（被 maidmarriage / superbwarfare 占用）改为 `;`（分号，未被占用）
2) 文案里的 按 J / Shift+J 同步改成 分号
3) 小队小键盘按键只接受 Shift 作为技能修饰键（避免 Ctrl+KP5 被 SexMod 抢）
"""
import io

# ---------- story.js 文案 ----------
p = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(p, encoding='utf-8').read()
n1 = s.count('\u6309 J')
s = s.replace('\u6309 J', '\u6309 \u5206\u53f7 ;')
s = s.replace('Shift+J', 'Shift + \u5206\u53f7 ;')
s = s.replace('\uff08\u6ca1\u6709\u9f20\u6807\u4e5f\u80fd\u73a9\uff1aJ / Shift+J\u3002\uff09',
              '\uff08\u6ca1\u6709\u9f20\u6807\u4e5f\u80fd\u73a9\uff1a\u5206\u53f7 ; \u4ea4\u4e92\uff0cShift + \u5206\u53f7 ; \u6f5c\u884c\u4ea4\u4e92\u3002\uff09')
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('story.js 文案改写：按J 命中 %d 处' % n1)

# ---------- 客户端按键：J(74) -> ;(59) ----------
p2 = 'game/.minecraft/kubejs/client_scripts/story_key_input.js'
c = io.open(p2, encoding='utf-8').read()
c = c.replace("// J：跟最近的人说话 / 点亮最近的灯 / 合上簿子 / 右键碑",
              "// 分号 ;：跟最近的人说话 / 点亮最近的灯 / 合上簿子 / 站到碑旁选结局")
c = c.replace("// Shift+J：潜行版（在名字簿上落笔，划掉最近村民的名字）",
              "// Shift + 分号 ;：潜行版（在名字簿上落笔，划掉最近村民的名字）")
c = c.replace("else if (key === 74) cmd = 'mkact'                            // J",
              "else if (key === 59) cmd = 'mkact'                            // 分号 ;")
io.open(p2, 'w', encoding='utf-8', newline='\n').write(c)
print('client story_key_input.js: J -> ;')

# ---------- 小队按键：只允许 Shift ----------
p3 = 'game/.minecraft/kubejs/client_scripts/squad_key_input.js'
q = io.open(p3, encoding='utf-8').read()
old = """    // GLFW 淇グ浣嶏細SHIFT=1, CONTROL=2, ALT=4, SUPER=8
    var shift = ((mods | 0) & 1) !== 0"""
if old not in q:
    # 文件是乱码注释，用更宽松的锚点
    idx = q.find('var shift = ((mods | 0) & 1) !== 0')
    assert idx > 0, 'squad shift anchor not found'
    ins = "    // 只接受 Shift 作为「技能」修饰键；Ctrl/Alt 组合交给别的模组（如 SexMod 的 Ctrl+KP5）\n    if (((mods | 0) & 6) !== 0) return false\n"
    q = q[:idx] + ins + q[idx:]
else:
    q = q.replace(old, old.replace("var shift = ((mods | 0) & 1) !== 0",
                                   "if (((mods | 0) & 6) !== 0) return false\n    var shift = ((mods | 0) & 1) !== 0"), 1)
io.open(p3, 'w', encoding='utf-8', newline='\n').write(q)
print('squad_key_input.js: 忽略 Ctrl/Alt')
