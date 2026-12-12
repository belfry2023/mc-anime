@echo off
chcp 936 >nul
title mc-anime 低配优化
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\低配优化.ps1"
if errorlevel 1 pause