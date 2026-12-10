# -*- coding: utf-8 -*-
"""让女仆的近战走真实攻击（触发 EpicFight/ef_tlm 动作与击退），脚本伤害只做补充。"""
import io, os, sys

BASE = os.path.join(os.path.dirname(os.path.join(os.getcwd(), "")), "")
BASE = r"C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts"

def read(p):
    with io.open(p, "r", encoding="utf-8") as f:
        return f.read()

def write(p, s):
    with io.open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(s)

# ---------- 1. jujutsu.js: 新增 melee() ----------
p = os.path.join(BASE, "jujutsu.js")
s = read(p)
anchor = """  function fx(m, id, x, y, z, n, spread) {"""
melee = """  // 真实近战：近距离先走原版攻击（女仆身上的 EpicFight / ef_tlm 会接住动画、
  // 击退、附魔、粒子），伤害不足的部分再用脚本伤害补齐；远了就纯脚本结算。
  function melee(m, e, amount, id) {
    if (!hostile(m, e)) return false
    var real = false
    try {
      if (m.distanceToEntity(e) <= 3.9) {
        try {
          m.attack(e)
          real = true
        } catch (errA) {
          try {
            m.doHurtTarget(e)
            real = true
          } catch (errB) {}
        }
      }
    } catch (errD) {}
    if (real) {
      var weapon = 0
      try {
        var Attr = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
        weapon = m.getAttributeValue(Attr.ATTACK_DAMAGE)
      } catch (errW) {}
      var rest = amount - weapon
      if (rest > 0.5 && e.isAlive()) hit(m, e, rest, id)
      return true
    }
    return hit(m, e, amount, id)
  }
  function fx(m, id, x, y, z, n, spread) {"""
if anchor not in s:
    sys.exit("jujutsu anchor not found")
if "function melee(m, e, amount, id)" not in s:
    s = s.replace(anchor, melee, 1)
s = s.replace("    hit: hit,\n", "    hit: hit,\n    melee: melee,\n", 1)
# cleave 的逐段伤害（3.2 格内）改成真实攻击 -> 每段都有动作
s = s.replace("        hit(m, e, scaled(m, 28), 'cleave')",
              "        melee(m, e, scaled(m, 28), 'cleave')", 1)
write(p, s)
print("jujutsu.js: melee added")

# ---------- 2. squad_combo.js: 5 处近战结算 ----------
p = os.path.join(BASE, "squad_combo.js")
s = read(p)
reps = [
    ("    m.swing('main_hand')\n    j.hit(m, t, base, 'blade')",
     "    j.melee(m, t, base, 'blade')"),
    ("      m.swing('main_hand')\n      j.hit(m, a, dmgS, 'ranged')",
     "      j.melee(m, a, dmgS, 'ranged')"),
    ("      m.swing('main_hand')\n      j.hit(m, b, 40, 'ranged')",
     "      j.melee(m, b, 40, 'ranged')"),
    ("    m.swing('main_hand')\n    j.hit(m, c, base, 'blade')",
     "    j.melee(m, c, base, 'blade')"),
    ("    m.swing('main_hand')\n    for (var i = 0; i < Math.min(3, targets.length); i++) {\n      j.hit(m, targets[i], m.getAttributeValue(A.ATTACK_DAMAGE), 'ranged')",
     "    for (var i = 0; i < Math.min(3, targets.length); i++) {\n      j.melee(m, targets[i], m.getAttributeValue(A.ATTACK_DAMAGE), 'ranged')"),
]
n = 0
for a, b in reps:
    if a in s:
        s = s.replace(a, b, 1)
        n += 1
write(p, s)
print("squad_combo.js: %d/%d sites patched" % (n, len(reps)))

# ---------- 3. squad_support.js: 式神/魔法女仆近战 ----------
p = os.path.join(BASE, "squad_support.js")
s = read(p)
reps = [
    ("    spirit.swing('main_hand')\n    j.hit(spirit, target, spirit.getAttributeValue(A.ATTACK_DAMAGE), 'blade')",
     "    j.melee(spirit, target, spirit.getAttributeValue(A.ATTACK_DAMAGE), 'blade')"),
    ("        e.swing('main_hand')\n        var bladeDmg = e.getAttributeValue(A.ATTACK_DAMAGE)\n        if (global.mkSq && global.mkSq.execute(e, target, bladeDmg)) return\n        j.hit(e, target, bladeDmg, 'blade')",
     "        var bladeDmg = e.getAttributeValue(A.ATTACK_DAMAGE)\n        if (global.mkSq && global.mkSq.execute(e, target, bladeDmg)) return\n        j.melee(e, target, bladeDmg, 'blade')"),
]
n = 0
for a, b in reps:
    if a in s:
        s = s.replace(a, b, 1)
        n += 1
write(p, s)
print("squad_support.js: %d/%d sites patched" % (n, len(reps)))
