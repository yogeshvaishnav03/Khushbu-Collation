@echo off
title Khushbu Collection
cd /d "%~dp0"
curl -s -o nul http://localhost:3000 && (start http://localhost:3000 & exit /b 0)
where node >nul 2>nul || (echo Please install Node.js 22 or newer from https://nodejs.org and try again. & pause & exit /b 1)
if not exist node_modules call npm install --no-audit --no-fund
start "" /min cmd /c "for /l %%i in (1,1,180) do (curl -s -o nul http://localhost:3000 && start http://localhost:3000 && exit || timeout /t 1 >nul)"
node scripts\start.mjs prod
pause