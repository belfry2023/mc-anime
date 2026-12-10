# -*- coding: utf-8 -*-
import io, os, shutil, subprocess

ROOT = r"C:\Users\belfry\workspaceRE\mc-anime"
src = io.open(os.path.join(ROOT, "launch-game.ps1"), encoding="utf-8-sig").read()
a = src.index("# ---- 统一键位（战斗键优先")
b = src.index("# ---- 启动前清理：女仆模型包")
block = src[a:b]

tmp = os.path.join(ROOT, "downloads", "_keytest")
if os.path.isdir(tmp):
    shutil.rmtree(tmp)
os.makedirs(tmp)
shutil.copyfile(os.path.join(ROOT, r"game\.minecraft\options.txt"), os.path.join(tmp, "options.txt"))

test = "$mc = '" + tmp.replace("'", "''") + "'\n" + block + "\nWrite-Host 'BLOCK OK'\n"
tp = os.path.join(ROOT, "tools", "_test_keyblock.ps1")
io.open(tp, "w", encoding="utf-8-sig", newline="\r\n").write(test)

r = subprocess.run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", tp],
                   capture_output=True, text=True, encoding="utf-8", errors="replace")
print("stdout:", r.stdout.strip())
print("stderr:", r.stderr.strip()[:400])

new = io.open(os.path.join(tmp, "options.txt"), encoding="utf-8").read()
checks = {
    "key_key.millenaire.villages:key.keyboard.v:ALT": "村庄 -> Alt+V",
    "key_key.tacz.inspect.desc:key.keyboard.h:ALT": "枪械检视 -> Alt+H",
    "key_key.saveToolbarActivator:key.keyboard.unknown": "快捷栏保存解除",
    "key_key.superbwarfare.edit_mode:key.keyboard.d:ALT": "载具编辑 -> Alt+D",
    "key_key.mekanism.details:key.keyboard.unknown": "装备详情解除",
}
ok = True
for k, desc in checks.items():
    hit = k in new
    print(("  OK  " if hit else "  FAIL") + " " + desc)
    ok = ok and hit
print("ALL OK" if ok else "SOME FAILED")
