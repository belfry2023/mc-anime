import io

p = r"C:\Users\belfry\workspaceRE\mc-anime\tools\make-update.ps1"
s = io.open(p, encoding="utf-8-sig").read()
old = "    '^net-diag\\.ps1$',"
new = "    '^net-diag\\.ps1$',\n    '^tools/统一键位\\.ps1$',"
assert old in s, "anchor missing"
s = s.replace(old, new, 1)
io.open(p, "w", encoding="utf-8-sig", newline="\r\n").write(s)
print("whitelist patched")
