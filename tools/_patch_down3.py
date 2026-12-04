# -*- coding: utf-8 -*-
"""补：玩家附近 32 格内发现带 mk_down 但未登记的旧倒地女仆时，自动补登记。"""
import io

p = 'game/.minecraft/kubejs/server_scripts/squad_combo.js'
s = io.open(p, encoding='utf-8').read()

old = """    } catch (errSweep) {
      console.error('[MKSQ] sweep error: ' + errSweep)
    }"""
new = """    } catch (errSweep) {
      console.error('[MKSQ] sweep error: ' + errSweep)
    }
    // 兼容旧版本留下的倒地（服务器重启后登记表是空的）：玩家附近 32 格内补登记
    if (server.tickCount % 40 === 0) {
      try {
        server.players.forEach(function (p) {
          j.area(p, p.x, p.y, p.z, 32).forEach(function (e) {
            if (String(e.type) !== maidId) return
            if (!e.tags.contains('mk_down')) return
            var uid = String(e.uuid)
            if (DOWNED[uid]) return
            DOWNED[uid] = e
            p.tell('\u00a77[\u5c0f\u961f] \u53d1\u73b0\u4e00\u540d\u65e7\u7684\u5012\u5730\u5973\u4ec6\uff0c\u5df2\u63a5\u7ba1\u6551\u63f4\u3002')
          })
        })
      } catch (errAdopt) {}
    }"""

if old not in s:
    raise SystemExit('MARKER NOT FOUND')
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('patched adopt-old-downed')
