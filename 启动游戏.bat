@echo off
setlocal
cd /d "%~dp0"
echo [%date% %time%] === launcher start === >> "%~dp0run-log.txt"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0launch-game.ps1" >> "%~dp0run-log.txt" 2>&1
set RC=%errorlevel%
echo [%date% %time%] === launcher exit rc=%RC% === >> "%~dp0run-log.txt"
echo.
echo Launcher finished. exit code = %RC%
echo If the game window did not appear, send run-log.txt to the pack owner.
echo.
pause