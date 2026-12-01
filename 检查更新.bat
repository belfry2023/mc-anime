@echo off
setlocal
cd /d "%~dp0"
echo [%date% %time%] === update check start === >> "%~dp0run-log.txt"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0check-update.ps1" >> "%~dp0run-log.txt" 2>&1
set RC=%errorlevel%
echo [%date% %time%] === update check exit rc=%RC% === >> "%~dp0run-log.txt"
echo.
echo Update check finished. exit code = %RC%
echo.
pause