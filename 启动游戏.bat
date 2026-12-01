@echo off
chcp 936 >nul
setlocal
cd /d "%~dp0"
title mc-anime
echo ============================================
echo   mc-anime  启动器
echo   正在检查更新并启动游戏，请不要关闭这个窗口
echo   如果出现「现在更新吗？(Y/n)」，按 Y 再回车
echo ============================================
echo.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch-game.ps1"
set "RC=%errorlevel%"
echo.
echo 启动器已结束，退出码 = %RC%
echo 如果游戏窗口没有出现：请按回车后，把 run-log.txt 发给包主人。
echo.
pause
exit /b %RC%
