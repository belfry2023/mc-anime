import io
p = 'game/.minecraft/kubejs/server_scripts/mkw.js'
s = io.open(p, encoding='utf-8').read()
old = "  } catch (errB1) {\n    console.error('[MKWAR] explode(TNT) failed: ' + errB1)\n  }"
new = ("  } catch (errB1) {\n    if (!war.blastWarned) {\n      war.blastWarned = true\n"
       "      console.error('[MKWAR] explode(TNT) failed, fallback: ' + errB1)\n    }\n  }")
if old in s:
    s = s.replace(old, new, 1)
    io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
    print('patched warn flag')
else:
    print('already patched or anchor changed')
