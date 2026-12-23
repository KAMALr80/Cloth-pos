@echo off
title Thaan POS - demo
set THAAN_NO_BROWSER=1
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1" -Demo
pause
