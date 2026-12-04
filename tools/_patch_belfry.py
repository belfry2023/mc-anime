# -*- coding: utf-8 -*-
"""重做钟楼（有门、有窗、有钟、有屋顶、有石板路）与营地（有门）。"""
import io

P = 'game/.minecraft/kubejs/server_scripts/story.js'
src = io.open(P, encoding='utf-8', newline='').read()

start = src.index(u'function mkPlaceBelfry(p) {')
end = src.index(u'\nmkNearestNpc', start) if u'\nmkNearestNpc' in src[start:] else None
if end is None:
    end = src.index(u'\nfunction ', start + 10)

new_fn = u'''function mkPlaceBelfry(p) {
  var dim = String(p.level.dimension)
  var old = mkPosOf(p, 'belfry')
  if (old) return old
  var site = mkSiteInit(p)
  var cx = site.x + 48
  var cz = site.z
  var y0 = site.y - 1
  var srv = p.server
  function cmd(c) { try { srv.runCommandSilent('execute in ' + dim + ' run ' + c) } catch (e) { } }

  var x1 = cx - 4, x2 = cx + 4, z1 = cz - 4, z2 = cz + 4
  var wx1 = x1 + 1, wx2 = x2 - 1, wz1 = z1 + 1, wz2 = z2 - 1

  // 清场（含地基一圈）
  cmd('fill ' + (x1 - 1) + ' ' + y0 + ' ' + (z1 - 1) + ' ' + (x2 + 1) + ' ' + (y0 + 20) + ' ' + (z2 + 1) + ' minecraft:air')
  // 地基：石砖台 + 深板岩砖心
  cmd('fill ' + (x1 - 1) + ' ' + y0 + ' ' + (z1 - 1) + ' ' + (x2 + 1) + ' ' + y0 + ' ' + (z2 + 1) + ' minecraft:stone_bricks')
  cmd('fill ' + x1 + ' ' + y0 + ' ' + z1 + ' ' + x2 + ' ' + y0 + ' ' + z2 + ' minecraft:deepslate_bricks')
  // 一层墙体 5 格高
  cmd('fill ' + x1 + ' ' + (y0 + 1) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 5) + ' ' + z2 + ' minecraft:stone_bricks hollow')
  cmd('fill ' + wx1 + ' ' + (y0 + 1) + ' ' + wz1 + ' ' + wx2 + ' ' + (y0 + 5) + ' ' + wz2 + ' minecraft:air')
  // 门：西面朝村子，3 格宽 2 格高
  cmd('fill ' + x1 + ' ' + (y0 + 1) + ' ' + (cz - 1) + ' ' + x1 + ' ' + (y0 + 2) + ' ' + (cz + 1) + ' minecraft:air')
  cmd('setblock ' + x1 + ' ' + (y0 + 3) + ' ' + cz + ' minecraft:chiseled_stone_bricks')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (cz - 1) + ' minecraft:cobblestone_wall')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (cz + 1) + ' minecraft:cobblestone_wall')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 4) + ' ' + cz + ' minecraft:lantern[hanging=true]')
  // 一层窗（四面各一）
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 3) + ' ' + z1 + ' ' + (cx + 1) + ' ' + (y0 + 3) + ' ' + z1 + ' minecraft:glass_pane')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 3) + ' ' + z2 + ' ' + (cx + 1) + ' ' + (y0 + 3) + ' ' + z2 + ' minecraft:glass_pane')
  cmd('fill ' + x2 + ' ' + (y0 + 3) + ' ' + (cz - 1) + ' ' + x2 + ' ' + (y0 + 3) + ' ' + (cz + 1) + ' minecraft:glass_pane')
  // 二层地板（留中间通光）
  cmd('fill ' + x1 + ' ' + (y0 + 6) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 6) + ' ' + z2 + ' minecraft:stone_bricks')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 6) + ' ' + (cz - 1) + ' ' + (cx + 1) + ' ' + (y0 + 6) + ' ' + (cz + 1) + ' minecraft:air')
  // 二层墙 4 格高，四面开拱窗（看得见钟）
  cmd('fill ' + x1 + ' ' + (y0 + 7) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 10) + ' ' + z2 + ' minecraft:stone_bricks hollow')
  cmd('fill ' + wx1 + ' ' + (y0 + 7) + ' ' + wz1 + ' ' + wx2 + ' ' + (y0 + 10) + ' ' + wz2 + ' minecraft:air')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 8) + ' ' + z1 + ' ' + (cx + 1) + ' ' + (y0 + 9) + ' ' + z1 + ' minecraft:air')
  cmd('fill ' + (cx - 1) + ' ' + (y0 + 8) + ' ' + z2 + ' ' + (cx + 1) + ' ' + (y0 + 9) + ' ' + z2 + ' minecraft:air')
  cmd('fill ' + x1 + ' ' + (y0 + 8) + ' ' + (cz - 1) + ' ' + x1 + ' ' + (y0 + 9) + ' ' + (cz + 1) + ' minecraft:air')
  cmd('fill ' + x2 + ' ' + (y0 + 8) + ' ' + (cz - 1) + ' ' + x2 + ' ' + (y0 + 9) + ' ' + (cz + 1) + ' minecraft:air')
  // 钟
  cmd('setblock ' + cx + ' ' + (y0 + 11) + ' ' + cz + ' minecraft:dark_oak_planks')
  cmd('setblock ' + cx + ' ' + (y0 + 10) + ' ' + cz + ' minecraft:bell[attachment=ceiling,facing=north]')
  // 屋顶：铜块 + 铜台阶
  cmd('fill ' + x1 + ' ' + (y0 + 11) + ' ' + z1 + ' ' + x2 + ' ' + (y0 + 11) + ' ' + z2 + ' minecraft:oxidized_copper')
  cmd('fill ' + (x1 + 1) + ' ' + (y0 + 12) + ' ' + (z1 + 1) + ' ' + (x2 - 1) + ' ' + (y0 + 12) + ' ' + (z2 - 1) + ' minecraft:oxidized_copper')
  cmd('fill ' + (x1 + 2) + ' ' + (y0 + 13) + ' ' + (z1 + 2) + ' ' + (x2 - 2) + ' ' + (y0 + 13) + ' ' + (z2 - 2) + ' minecraft:oxidized_copper')
  cmd('setblock ' + cx + ' ' + (y0 + 14) + ' ' + cz + ' minecraft:lantern')
  // 四角灯 + 门前石板路
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (z1 - 1) + ' minecraft:lantern')
  cmd('setblock ' + (x2 + 1) + ' ' + (y0 + 1) + ' ' + (z1 - 1) + ' minecraft:lantern')
  cmd('setblock ' + (x1 - 1) + ' ' + (y0 + 1) + ' ' + (z2 + 1) + ' minecraft:lantern')
  cmd('setblock ' + (x2 + 1) + ' ' + (y0 + 1) + ' ' + (z2 + 1) + ' minecraft:lantern')
  cmd('fill ' + (site.x + 6) + ' ' + y0 + ' ' + (cz - 1) + ' ' + (x1 - 2) + ' ' + y0 + ' ' + (cz + 1) + ' minecraft:gravel')
  cmd('fill ' + (site.x + 6) + ' ' + (y0 + 1) + ' ' + cz + ' ' + (x1 - 2) + ' ' + (y0 + 3) + ' ' + cz + ' minecraft:air')

  mkSetPos(p, 'belfry', cx, y0 + 1, cz)
  mkSay(p, '§7钟楼立起来了：村子外侧 ' + mkRangeTo(p, cx, y0, cz) + ' 格 · ' + mkDir(p, cx, cz) + '，门口挂着灯，钟在里面。')
  return { x: cx, y: y0 + 1, z: cz }
}
'''

src = src[:start] + new_fn + src[end:]

# 营地加门（东面朝玩家一侧开 2 格高的门洞）
old_camp = u"""    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + cx + ' ' + (cy + 1) + ' ' + cz + ' minecraft:campfire')"""
new_camp = u"""    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + cx + ' ' + (cy + 1) + ' ' + cz + ' minecraft:campfire')
    // 门：东墙开 2 格高的门洞
    p.server.runCommandSilent('execute in ' + dim + ' run fill ' + (cx + 5) + ' ' + (cy + 1) + ' ' + (cz - 1) + ' ' + (cx + 5) + ' ' + (cy + 2) + ' ' + (cz + 1) + ' minecraft:air')
    p.server.runCommandSilent('execute in ' + dim + ' run setblock ' + (cx + 5) + ' ' + (cy + 3) + ' ' + cz + ' minecraft:oak_slab')"""
assert old_camp in src
src = src.replace(old_camp, new_camp, 1)

io.open(P, 'w', encoding='utf-8', newline='\n').write(src)
print('belfry rebuilt with door')
