@echo off
title Mai Home Auto - Cai dat may tram
cd /d "%~dp0"
where node >nul 2>&1 && goto conode
echo Dang cai Node.js...
winget install -e --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
set "PATH=%PATH%;%ProgramFiles%\nodejs"
where node >nul 2>&1 && goto conode
echo Khong cai duoc Node.js. Hay tai tai https://nodejs.org roi chay lai file nay.
pause
exit /b 1
:conode
call npm install --omit=dev --no-audit --no-fund
if errorlevel 1 goto loi
node cai-dat.js
if errorlevel 1 goto loi
wscript "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\MaiHomeAuto.vbs"
echo.
echo XONG. May tram dang chay ngam va se tu bat khi mo may.
pause
exit /b 0
:loi
echo Cai dat chua thanh cong. Hay chup man hinh nay lai.
pause
exit /b 1
