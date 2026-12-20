@echo off
title SPX server - keep this window open during the service
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "RUNDOWN=http://localhost:5656/gc/CFF%%20Thika%%20Kisii%%20Estate/Service%%20Rundown"

REM Free SPX's port 5656: closes another program (e.g. an older SPX) that holds it,
REM again if it reopens, and stops it if it is a Windows service.
REM   exit 0 = port free, 2 = this SPX is already running, 1 = could not free it
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0free-port.ps1" -Port 5656
if errorlevel 2 goto alreadyrunning
if errorlevel 1 goto otherspx

echo.
echo  SPX is starting. Keep this window open while you use SPX.
echo  Close it (or press Ctrl+C) to shut SPX down.
echo.
REM open the Service Rundown in the browser a few seconds after the server starts
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process '%RUNDOWN%'"
node server.js
echo.
echo SPX has stopped.
pause
exit /b 0

:alreadyrunning
echo.
echo  SPX is already running (its black "SPX server" window is open somewhere).
echo  Opening the Service Rundown...
start "" "%RUNDOWN%"
timeout /t 4 >nul
exit /b 0

:otherspx
echo.
echo  ==========================================================================
echo   SPX cannot start: another program keeps using port 5656 (see above).
echo   Follow the steps above, then double-click "Start SPX" again.
echo  ==========================================================================
echo.
pause
exit /b 1
