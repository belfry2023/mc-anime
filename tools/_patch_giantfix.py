# -*- coding: utf-8 -*-
"""修复 giants.js 的 findStorms：错误的 list.size 三元迭代导致 IndexOutOfBounds，
使 /mkstorm 与 tick 同步全部报错。改用 forEach（jujutsu.js 已验证可用）+ toArray 兜底。"""
import io

P = r"C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts\giants.js"

OLD = """function findStorms(level, near) {
  var out = []
  try {
    var list = level.getEntitiesWithin(near.boundingBox.inflate(160))
    for (var i = 0; i < list.size ? list.size() : list.length; i++) {
      var e = list.size ? list.get(i) : list[i]
      if (isStorm(e)) out.push(e)
    }
  } catch (err) {
    console.error('[MKGIANT] findStorms: ' + err)
  }
  return out
}"""

NEW = """function findStorms(level, near) {
  var out = []
  try {
    var list = level.getEntitiesWithin(near.boundingBox.inflate(160))
    if (list && typeof list.forEach === 'function') {
      list.forEach(function (e) {
        if (isStorm(e)) out.push(e)
      })
      return out
    }
    var arr = list.toArray()
    for (var i = 0; i < arr.length; i++) {
      if (isStorm(arr[i])) out.push(arr[i])
    }
  } catch (err) {
    console.error('[MKGIANT] findStorms: ' + err)
  }
  return out
}"""

with io.open(P, "r", encoding="utf-8") as f:
    src = f.read()

if OLD not in src:
    raise SystemExit("FAIL: 未找到目标代码块")

if "list.forEach(function (e) {\n        if (isStorm(e)) out.push(e)" in src:
    raise SystemExit("SKIP: 已修复过")

src = src.replace(OLD, NEW, 1)

with io.open(P, "w", encoding="utf-8", newline="\n") as f:
    f.write(src)

print("patched giants.js findStorms (forEach)")
