import io

p = r'C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts\giants.js'
src = io.open(p, encoding='utf-8').read()

old_sel = """const SEL_GIANT = '@e[type=' + GIANT_ID + ',tag=mk_giant]'
const SEL_ONE = '@e[type=' + GIANT_ID + ',tag=mk_giant,limit=1,sort=nearest]'"""
new_sel = """// 注意：summon 的 Tags 在这个实体上不生效（实测带 tag 的选择器永远匹配 0），
// 所以判定 / 取血量一律「只按实体类型」选，不依赖 tag。
const SEL_GIANT = '@e[type=' + GIANT_ID + ']'
const SEL_ONE = '@e[type=' + GIANT_ID + ',limit=1,sort=nearest]'"""
assert old_sel in src, 'sel block not found'
src = src.replace(old_sel, new_sel)

old_cnt = """function stormCount(server) {
  try {
    var r = cmd(server, 'execute if entity ' + SEL_GIANT + ' run bossbar set ' + BAR + ' visible true')
    return r ? 1 : 0
  } catch (err) {
    return 0
  }
}"""
new_cnt = """function stormCount(server) {
  try {
    // execute if entity <选择器> 命中会返回 1，不再依赖 bossbar 那条链的结果
    var r = cmd(server, 'execute if entity ' + SEL_GIANT)
    return (r && r > 0) ? 1 : 0
  } catch (err) {
    return 0
  }
}

function stormCountTagged(server) {
  try {
    var r = cmd(server, 'execute if entity @e[type=' + GIANT_ID + ',tag=mk_giant]')
    return (r && r > 0) ? 1 : 0
  } catch (err) {
    return 0
  }
}"""
assert old_cnt in src, 'stormCount not found'
src = src.replace(old_cnt, new_cnt)

src = src.replace("'kill @e[type=' + GIANT_ID + ',tag=mk_giant]'", "SEL_GIANT")

io.open(p, 'w', encoding='utf-8', newline='\n').write(src)
print('patched giants.js')
