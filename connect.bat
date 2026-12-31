@echo off
rem Double-click this on Windows instead of typing "npm run connect".
cd /d "%~dp0"
set GH_REPO=VuMadeIt/next-in-line
where node >nul 2>nul || (echo Install Node.js first: https://nodejs.org & pause & exit /b 1)
node src\connect.js
pause
