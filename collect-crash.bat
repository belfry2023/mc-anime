@echo off
setlocal
cd /d "%~dp0"
set "PS1=%~dp0收集闪退信息.ps1"
if not exist "%PS1%" set "PS1=%~dp0collect-crash.ps1"
if not exist "%PS1%" (
  echo [错误] 没找到 收集闪退信息.ps1，请把 bat 和 ps1 放在同一个文件夹里。
  pause
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%PS1%"