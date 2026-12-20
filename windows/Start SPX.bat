@echo off
REM Start SPX: stops any SPX that is running, gets the latest SPX from GitHub (this PC's
REM projects and rundowns are kept), then starts SPX and opens the Service Rundown.
REM It runs from a copy in TEMP because the update can replace this file.
if /i not "%~1"=="--run" (
  copy /y "%~f0" "%TEMP%\spx-start.bat" >nul
  "%TEMP%\spx-start.bat" --run "%~dp0"
  exit /b
)
setlocal
set "WIN=%~2"
title CFF SPX server - keep this window open during the service
cd /d "%WIN%.."
set "PATH=%ProgramFiles%\Git\cmd;%ProgramFiles%\nodejs;%PATH%"
set "RUNDOWN=http://localhost:5656/gc/CFF%%20Thika%%20Kisii%%20Estate/Service%%20Rundown"


echo.
echo  [1/3] Stopping SPX if it is running...
powershell -NoProfile -ExecutionPolicy Bypass -File "%WIN%free-port.ps1" -Port 5656 -All
if errorlevel 1 goto cannotstop

echo  [2/3] Getting the latest SPX...
call :update
REM Desktop shortcuts (after the update, so new names and icons apply at once)
powershell -NoProfile -ExecutionPolicy Bypass -File "%WIN%shortcuts.ps1"

echo  [3/3] Starting SPX. Keep this window open while you use SPX.
echo        Close it (or double-click "Stop CFF SPX") to shut SPX down.
echo.
REM open the Service Rundown in the browser a few seconds after the server starts
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep 4; Start-Process '%RUNDOWN%'"
node server.js
echo.
echo SPX has stopped.
pause
exit /b 0

:update
where git >nul 2>nul || ( echo        Git is not installed - starting the version on this PC. & exit /b 0 )
git fetch --depth 1 origin master >nul 2>nul || ( echo        No internet - starting the version on this PC. & exit /b 0 )
for /f %%h in ('git rev-parse HEAD') do set "OLD=%%h"
for /f %%h in ('git rev-parse origin/master') do set "NEW=%%h"
if "%OLD%"=="%NEW%" ( echo        Already up to date. & goto deps )
REM keep this PC's projects and rundowns: back them up, update, put them back
for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%t"
set "BACKUP=%USERPROFILE%\SPX-backups\DATAROOT-%STAMP%"
robocopy "DATAROOT" "%BACKUP%" /E /NFL /NDL /NJH /NJS /NP >nul
git reset --hard origin/master >nul || ( echo        Update failed - starting the version on this PC. & exit /b 0 )
robocopy "%BACKUP%" "DATAROOT" /E /NFL /NDL /NJH /NJS /NP >nul
echo        Updated.
git diff --quiet %OLD% HEAD -- package.json package-lock.json || goto install
:deps
if exist "node_modules" exit /b 0
:install
echo        Installing packages...
call npm install --omit=dev --no-audit --no-fund >nul
exit /b 0

:cannotstop
echo.
echo  ==========================================================================
echo   SPX cannot start: another program keeps using port 5656 (see above).
echo   Follow the steps above, then double-click "CFF SPX" again.
echo  ==========================================================================
echo.
pause
exit /b 1
