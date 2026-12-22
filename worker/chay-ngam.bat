@echo off
cd /d "%~dp0"
:lap
node may-tram.js
if %errorlevel%==0 exit /b
timeout /t 15 /nobreak >nul 2>&1 || ping -n 16 127.0.0.1 >nul
goto lap
