@echo off
title FC27 Live Tournament Auction (Public Internet via Cloudflare Tunnel)
cd /d "%~dp0"

where cloudflared >nul 2>&1
if %errorlevel% neq 0 (
  echo ===================================================================
  echo  cloudflared is not installed yet!
  echo  Install it for free ^(no account, no card^) by running:
  echo    winget install --id Cloudflare.cloudflared
  echo  Then close and re-run this script.
  echo ===================================================================
  pause
  exit /b 1
)

if not exist "client\dist\index.html" (
  echo Building frontend...
  cd client && call npm run build && cd ..
)
if not exist "server\dist\index.js" (
  echo Building server...
  cd server && call npm run build && cd ..
)

netstat -ano | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if %errorlevel% equ 0 (
  echo FC27 Auction Server is already running on port 3000.
) else (
  echo Starting FC27 Auction Server in background window...
  start "FC27 Auction Server" cmd /k "cd /d "%~dp0" && node server\dist\index.js"
  timeout /t 2 /nobreak >nul
)
echo.
echo Opening free Cloudflare Quick Tunnel...
echo Copy the https://....trycloudflare.com link below and share it with your friends!
echo.
cloudflared tunnel --url http://localhost:3000
pause
