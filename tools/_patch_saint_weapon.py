# -*- coding: utf-8 -*-
import io

p = r"C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts\army.js"
s = io.open(p, encoding="utf-8").read()

old = """    } else if (key === 'saint') {
      m.setItemSlot(Slots.MAINHAND, Item.of('touhou_little_maid_spell:star_shadow_staff'))"""

new = """    } else if (key === 'saint') {
      // 换成 EpicFight 大剑：ef_tlm 会接住 BroadBlade 动作，近战才有挥砍动画
      m.setItemSlot(
        Slots.MAINHAND,
        Item.of('epicfight:netherite_greatsword', {
          Unbreakable: true,
          display: { Name: '{"text":"咒具·无量空处","color":"light_purple","italic":false}' },
          Enchantments: [{ id: 'minecraft:sharpness', lvl: 3 }]
        })
      )"""

if old in s:
    s = s.replace(old, new, 1)
    io.open(p, "w", encoding="utf-8", newline="\n").write(s)
    print("army.js: saint weapon -> epicfight:netherite_greatsword")
else:
    print("anchor missing; saint block:")
    i = s.find("key === 'saint'")
    print(s[i - 200:i + 300])
