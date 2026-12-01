@echo off
chcp 936 >nul
title mc-anime 一键安装
setlocal
set "URL=https://mc-anime.oss-cn-hangzhou.aliyuncs.com/install.ps1"
set "OUT=%TEMP%\mc_install.ps1"
echo.
echo   mc-anime 一键安装：先取安装脚本，然后自动下载 ^(1.85GB^) 并安装。
echo   请不要关闭这个窗口。
echo.
curl.exe -L -sS -o "%OUT%" "%URL%"
if errorlevel 1 powershell -NoProfile -Command "try{$ProgressPreference='SilentlyContinue';Invoke-WebRequest -Uri '%URL%' -OutFile '%OUT%' -UseBasicParsing}catch{exit 1}"
if not exist "%OUT%" (echo 下载安装脚本失败，请检查网络。 & pause & exit /b 1)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%OUT%"
set RC=%errorlevel%
echo.
if not "%RC%"=="0" (echo 安装脚本退出码 %RC%)
pause
