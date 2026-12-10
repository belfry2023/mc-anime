@echo off
chcp 936 >nul
title 统一键位
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\统一键位.ps1"
echo.
pause
