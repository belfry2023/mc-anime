# -*- coding: utf-8 -*-
"""giants.js 第三轮：spawnStorm 增加「指令召唤」兜底。
WSM 的凋灵风暴实体可能无法通过 KubeJS createEntity/addFreshEntity 直接放入世界
（WitherStormBase 对世界有额外依赖），这里在直接放置失败后改用原版 /summon，
再回扫附近实体拿到它，用于血条与状态跟踪。
"""
import io

P = r"C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts\giants.js"

with io.open(P, "r", encoding="utf-8") as f:
    src = f.read()

OLD = """  if (!e) {
    p.tell('§c召唤失败：createEntity 返回 null（确认 witherstormmod 已加载）')
    return null
  }
  try {
    e.setPosition(x, y, z)
    e.addTag('mk_giant')
    level.addFreshEntity(e)
  } catch (err2) {
    console.error('[MKGIANT] addFreshEntity failed: ' + err2)
    p.tell('§c召唤失败：放置实体抛错 → ' + err2)
    return null
  }
  gLog('spawn ' + Math.round(x) + ',' + Math.round(y) + ',' + Math.round(z))
  return e"""

NEW = """  if (e) {
    try {
      e.setPosition(x, y, z)
      e.addTag('mk_giant')
      level.addFreshEntity(e)
      gLog('spawn ' + Math.round(x) + ',' + Math.round(y) + ',' + Math.round(z))
      return e
    } catch (err2) {
      console.error('[MKGIANT] addFreshEntity failed: ' + err2)
      p.tell('§7直接放置失败（' + err2 + '），改用指令召唤…')
    }
  }

  // 兜底：原版 /summon，再回扫附近实体把它找回来
  var sx = Math.round(x * 100) / 100
  var sy = Math.round(y * 100) / 100
  var sz = Math.round(z * 100) / 100
  var out = cmd(
    p.server,
    'summon ' +
      GIANT_ID +
      ' ' +
      sx +
      ' ' +
      sy +
      ' ' +
      sz +
      ' {Tags:["mk_giant"],PersistenceRequired:1b}'
  )
  if (out === null) {
    p.tell('§c召唤失败：/summon 也执行失败，见日志 [MKGIANT] command failed。')
    return null
  }
  var cand = findStorms(level, p)
  var best = null
  var bestD = 1e9
  cand.forEach(function (s) {
    var dd = (s.x - x) * (s.x - x) + (s.z - z) * (s.z - z)
    if (dd < bestD) {
      bestD = dd
      best = s
    }
  })
  if (!best) {
    p.tell('§c召唤指令已执行，但附近没找到 ' + GIANT_ID + ' 实体（可能 mod 未注册该实体类型）。')
    return null
  }
  try {
    best.addTag('mk_giant')
  } catch (err3) {}
  gLog('spawn via summon ' + sx + ',' + sy + ',' + sz)
  return best"""

if NEW in src:
    raise SystemExit("SKIP: already patched")
if OLD not in src:
    raise SystemExit("FAIL: anchor not found")

src = src.replace(OLD, NEW, 1)

with io.open(P, "w", encoding="utf-8", newline="\n") as f:
    f.write(src)

print("patched spawnStorm: summon fallback")
