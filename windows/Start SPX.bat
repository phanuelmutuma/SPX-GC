@echo off
title SPX server - keep this window open during the service
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "RUNDOWN=http://localhost:5656/gc/CFF%%20Thika%%20Kisii%%20Estate/Service%%20Rundown"

REM Is something already using SPX's port 5656?
REM   exit 0 = port free, 2 = this SPX is already running, 1 = another program (e.g. an older SPX)
powershell -NoProfile -Command "$c = Get-NetTCPConnection -LocalPort 5656 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1; if (-not $c) { exit 0 }; $p = Get-CimInstance Win32_Process -Filter ('ProcessId=' + $c.OwningProcess); if ($p.Name -eq 'node.exe' -and $p.CommandLine -like '*server.js*') { exit 2 }; Write-Host ''; Write-Host ('   Program: ' + $p.Name); if ($p.ExecutablePath) { Write-Host ('   Location: ' + $p.ExecutablePath) }; exit 1"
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
echo   Another SPX is already running - close it first.
echo.
echo   The program shown above is using port 5656, which this SPX needs.
echo   It is most likely the older SPX (version 1.1.2) on this PC.
echo.
echo   1. Close the older SPX: close its window, or end it in Task Manager.
echo   2. Then double-click "Start SPX" again.
echo.
echo   If it starts by itself every time Windows starts, remove it from
echo   Task Manager - Startup apps.
echo  ==========================================================================
echo.
pause
exit /b 1
