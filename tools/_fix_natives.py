# -*- coding: utf-8 -*-
import io
p = 'launch-game.ps1'
t = io.open(p, 'r', encoding='utf-8').read()   # 通用换行 → 统一成 \n
need = "$natives  = Join-Path $mc 'natives'"
if need in t:
    print('already present')
else:
    old = "} catch { }\n$forgeVer = '1.20.1-forge-47.4.29'"
    if old not in t:
        # 容错：允许中间有空白行
        import re
        m = re.search(r"\} catch \{ \}\s*\n\s*\$forgeVer = '1\.20\.1-forge-47\.4\.29'", t)
        if not m:
            raise SystemExit('anchor not found')
        t = t[:m.start()] + "} catch { }\n\n" + need + "\n$forgeVer = '1.20.1-forge-47.4.29'" + t[m.end():]
    else:
        t = t.replace(old, "} catch { }\n\n" + need + "\n$forgeVer = '1.20.1-forge-47.4.29'", 1)
    io.open(p, 'w', encoding='utf-8', newline='\r\n').write(t)
    print('natives line restored')
