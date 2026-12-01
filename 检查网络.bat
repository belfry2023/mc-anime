@echo off
chcp 936 >nul
setlocal
cd /d "%~dp0"
title mc-anime 联网诊断
echo ============================================
echo   mc-anime  联网诊断（约 30 秒）
echo   检测项目：DNS / TCP443 / curl / Windows网络栈 / 清单解析
echo ============================================
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0net-diag.ps1"
echo.
echo 诊断结束，正在打开 net-log.txt ...
if exist "%~dp0net-log.txt" start "" notepad "%~dp0net-log.txt"
echo 把 net-log.txt 发给包主人即可定位问题。
echo.
pause
exit /b 0
