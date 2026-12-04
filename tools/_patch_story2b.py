# -*- coding: utf-8 -*-
"""给 mkAutoTalk 加 force 参数：按 J 时即使说过也能重听（并把选项窗口重新打开）。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/story.js'
s = io.open(p, encoding='utf-8').read()

old = """function mkAutoTalk(p) {
  var s = mkCurStep(p)
  if (!s || s.type !== 'talk') return
  var key = String(mkStage(p)) + '_' + String(mkStep(p))
  if (mkD(p).getString('mkTalkKey') === key) return
  var npc = mkNearestNpc(p, 7)
  if (!npc) return
  mkD(p).putString('mkTalkKey', key)
  mkSay(p, '\u00a78\uff08' + (npc.getName ? String(npc.getName().getString()) : '\u6709\u4eba') + '\u62ac\u8d77\u5934\u770b\u4f60\u3002\uff09')
  mkShowNode(p, s.node)
}"""

new = """function mkAutoTalk(p, force) {
  var s = mkCurStep(p)
  if (!s || s.type !== 'talk') return
  var key = String(mkStage(p)) + '_' + String(mkStep(p))
  var said = mkD(p).getString('mkTalkKey') === key
  if (said && !force) return
  var npc = force ? null : mkNearestNpc(p, 7)
  if (!force && !npc) return
  if (!force) mkD(p).putString('mkTalkKey', key)
  if (npc) mkSay(p, '\u00a78\uff08' + (npc.getName ? String(npc.getName().getString()) : '\u6709\u4eba') + '\u62ac\u8d77\u5934\u770b\u4f60\u3002\uff09')
  mkShowNode(p, s.node)
}"""

assert old in s, 'mkAutoTalk not found'
s = s.replace(old, new, 1)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('patched mkAutoTalk')
