@echo off
title SPX server - keep this window open during the service
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\nodejs;%PATH%"
echo.
echo  SPX is starting. Keep this window open while you use SPX.
echo  Close it (or press Ctrl+C) to shut SPX down.
echo.
REM open the Service Rundown in the browser a few seconds after the server starts
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process 'http://localhost:5656/gc/CFF%%20Thika%%20Kisii%%20Estate/Service%%20Rundown'"
node server.js
echo.
echo SPX has stopped.
pause
