@echo off
title Thaan POS - keep this window open
cd /d "%~dp0..\backend"
start "Thaan POS API" /min cmd /c "php artisan serve --host=127.0.0.1 --port=8000"
cd /d "%~dp0..\frontend"
start "" /min cmd /c "timeout /t 6 >nul & start http://localhost:3000"
call npm run start
