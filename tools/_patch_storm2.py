# -*- coding: utf-8 -*-
"""giants.js 第二轮加固：/mkstorm 依旧报“意外错误”，但日志无任何 KubeJS 输出 →
说明异常来自 Java 调用（玩家源不写日志）。这轮把整条链路都包起来并自报错误：
1) /mkstorm 主体 try/catch，出错直接 p.tell 出错误文本 + console.error
2) spawnStorm 的 createEntity / setPosition / addFreshEntity 逐步 try/catch 并记录
3) bossbar / title 的 JSON 里空格转义成 \\u0020，避免命令参数解析失败
"""
import io

P = r"C:\Users\belfry\workspaceRE\mc-anime\game\.minecraft\kubejs\server_scripts\giants.js"

with io.open(P, "r", encoding="utf-8") as f:
    src = f.read()

changed = []


def rep(old, new, tag):
    global src
    if new in src:
        return
    if old not in src:
        raise SystemExit("FAIL: 未找到锚点 " + tag)
    src = src.replace(old, new, 1)
    changed.append(tag)


# --- 1) 空格转义工具 + announce / startBar 去空格 ---
OLD_ANNOUNCE = """function announce(server, text, subtitle, color) {
  cmd(server, 'title @a times 10 60 20')
  cmd(server, 'title @a subtitle {"text":"' + (subtitle || '') + '","color":"gray"}')
  cmd(server, 'title @a title {"text":"' + text + '","color":"' + (color || 'dark_purple') + '"}')
}"""
NEW_ANNOUNCE = """function jstr(s) {
  return String(s === null || s === undefined ? '' : s).replace(/ /g, '\\\\u0020')
}

function announce(server, text, subtitle, color) {
  cmd(server, 'title @a times 10 60 20')
  cmd(server, 'title @a subtitle {"text":"' + jstr(subtitle) + '","color":"gray"}')
  cmd(server, 'title @a title {"text":"' + jstr(text) + '","color":"' + (color || 'dark_purple') + '"}')
}"""
rep(OLD_ANNOUNCE, NEW_ANNOUNCE, "announce")

OLD_BAR = """  cmd(server, 'bossbar add ' + BAR + ' {"text":"' + GIANT_NAME + '","color":"dark_purple","overlay":"notched_20"}')"""
NEW_BAR = """  cmd(server, 'bossbar add ' + BAR + ' {"text":"' + jstr(BAR_NAME) + '","color":"dark_purple"}')"""
rep(OLD_BAR, NEW_BAR, "bossbar")

# --- 2) 加 BAR_NAME 常量 ---
OLD_CONST = """const GIANT_NAME = '§5巨影 · 凋灵风暴'"""
NEW_CONST = """const GIANT_NAME = '§5巨影 · 凋灵风暴'
const BAR_NAME = '§5巨影·凋灵风暴'"""
rep(OLD_CONST, NEW_CONST, "bar-name-const")

# --- 3) spawnStorm 全面加固 ---
OLD_SPAWN = """  var e = level.createEntity(GIANT_ID)
  if (!e) {
    p.tell('§c召唤失败：找不到实体 ' + GIANT_ID + '，确认 witherstormmod 已装好。')
    return null
  }
  e.setPosition(x, y, z)
  e.addTag('mk_giant')
  level.addFreshEntity(e)
  gLog('spawn ' + Math.round(x) + ',' + Math.round(y) + ',' + Math.round(z))
  return e"""
NEW_SPAWN = """  var e = null
  try {
    e = level.createEntity(GIANT_ID)
  } catch (err1) {
    console.error('[MKGIANT] createEntity(' + GIANT_ID + ') failed: ' + err1)
    p.tell('§c召唤失败：createEntity 抛错 → ' + err1)
  }
  if (!e) {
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
rep(OLD_SPAWN, NEW_SPAWN, "spawn")

# --- 4) /mkstorm 主体 try/catch ---
OLD_HEAD = """        var p = playerOf(ctx)
        if (!p) return 0
        var server = ctx.source.server
        var old = findStorms(p.level, p)"""
NEW_HEAD = """        var p = playerOf(ctx)
        if (!p) return 0
        var server = ctx.source.server
        try {
        var old = findStorms(p.level, p)"""
rep(OLD_HEAD, NEW_HEAD, "mkstorm-head")

OLD_TAIL = """        p.tell(msgs[Math.floor(Math.random() * msgs.length)])
        return 1
      })"""
NEW_TAIL = """        p.tell(msgs[Math.floor(Math.random() * msgs.length)])
        return 1
        } catch (err) {
          console.error('[MKGIANT] mkstorm: ' + err)
          try {
            p.tell('§c/mkstorm 出错：' + err)
          } catch (e2) {}
          return 0
        }
      })"""
rep(OLD_TAIL, NEW_TAIL, "mkstorm-tail")

with io.open(P, "w", encoding="utf-8", newline="\n") as f:
    f.write(src)

print("patched:", ", ".join(changed) if changed else "no change")
