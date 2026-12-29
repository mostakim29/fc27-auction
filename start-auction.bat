@echo off
title FC27 Live Tournament Auction (Local + Wi-Fi)
cd /d "%~dp0"

if not exist "client\dist\index.html" (
  echo Building frontend for first time...
  cd client && call npm run build && cd ..
)
if not exist "server\dist\index.js" (
  echo Building server for first time...
  cd server && call npm run build && cd ..
)

echo.
echo Starting FC27 Live Auction Server on port 3000...
echo Share the Wi-Fi URL below with friends on the same network!
echo.
node server\dist\index.js
pause
