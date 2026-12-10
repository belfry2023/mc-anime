# -*- coding: utf-8 -*-
"""给 giants.js 加 /mkping 自检命令，并在 /mkstorm 入口打一条标记消息。"""
import io, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
f = os.path.join(ROOT, 'game', '.minecraft', 'kubejs', 'server_scripts', 'giants.js')
s = io.open(f, encoding='utf-8').read()
orig = s

# 1) mkstorm 入口标记：在 try { 之后第一行打印
old_entry = """        var server = ctx.source.server
        try {
        var old = findStorms(p.level, p)"""
new_entry = """        var server = ctx.source.server
        try {
        p.tell('\\u00a77[mkstorm] 收到指令，开始检查场地\\u00a7r')
        var old = findStorms(p.level, p)"""
if old_entry in s:
    s = s.replace(old_entry, new_entry, 1)
    print('[ok] mkstorm 入口标记已加')
else:
    print('[--] mkstorm 入口未匹配')

# 2) 在 mkstorm 注册块之后追加 /mkping（找到开始下一个 event.register 的位置插入）
anchor = "\n  event.register(\n    L('mkgiantnight')"
ping = """
  event.register(
    L('mkping').executes((ctx) => {
      var p = playerOf(ctx)
      if (p) p.tell('\\u00a7a[mkping] pong — 脚本命令通道正常\\u00a7r')
      return 1
    })
  )
"""
if anchor in s and "L('mkping')" not in s:
    s = s.replace(anchor, ping + anchor, 1)
    print('[ok] /mkping 已加')
else:
    print('[--] mkping 未加（锚点缺失或已存在）')

assert s != orig, 'nothing changed'
io.open(f, 'w', encoding='utf-8', newline='\n').write(s)
print('[ok] written', len(s), 'chars')
