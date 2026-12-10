import io, os

root = r"C:\Users\belfry\workspaceRE\mc-anime"
ps1 = os.path.join(root, "tools", "统一键位.ps1")
s = io.open(ps1, encoding="utf-8").read()
io.open(ps1, "w", encoding="utf-8-sig", newline="\r\n").write(s)

bat = os.path.join(root, "统一键位.bat")
lines = [
    "@echo off",
    "chcp 936 >nul",
    "title 统一键位",
    'powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\\统一键位.ps1"',
    "echo.",
    "pause",
]
io.open(bat, "w", encoding="gbk", newline="\r\n").write("\r\n".join(lines) + "\r\n")
print("ok", os.path.getsize(bat))
