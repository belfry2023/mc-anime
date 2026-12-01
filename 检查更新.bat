@echo off
chcp 936 >nul
setlocal
cd /d "%~dp0"
title mc-anime 检查更新
echo ============================================
echo   mc-anime  检查更新
echo ============================================
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0check-update.ps1"
set "RC=%errorlevel%"
echo.
echo 检查更新已结束，退出码 = %RC%
echo.
pause
exit /b %RC%
