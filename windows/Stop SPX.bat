@echo off
title Stop SPX
echo.
echo  Stopping SPX (port 5656)...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0free-port.ps1" -Port 5656 -All -Tray
if errorlevel 1 (
  echo.
  echo  SPX could not be stopped - see the message above.
  echo.
  pause
  exit /b 1
)
echo.
echo  SPX is stopped. Double-click "CFF SPX" to run it again.
timeout /t 5 >nul
exit /b 0
