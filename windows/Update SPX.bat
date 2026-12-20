@echo off
setlocal
title Update SPX
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\Git\cmd;%ProgramFiles%\nodejs;%PATH%"

echo.
echo === Updating SPX from GitHub ===
echo.
REM Stop SPX (this one, or an older SPX holding the port): the update needs it closed.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0free-port.ps1" -Port 5656 -All -Tray
if errorlevel 1 ( echo SPX could not be stopped - see the message above. & pause & exit /b 1 )

git fetch --depth 1 origin master || ( echo Could not reach GitHub. Check the internet connection. & pause & exit /b 1 )

REM Back up this PC's projects and rundowns first: the update replaces them with the latest from GitHub.
for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%t"
set "BACKUP=%USERPROFILE%\SPX-backups\DATAROOT-%STAMP%"
echo Backing up projects to %BACKUP% ...
robocopy "DATAROOT" "%BACKUP%" /E /NFL /NDL /NJH /NJS /NP >nul

REM Everything after the reset is one block: cmd reads it before the reset replaces this file.
(
  git reset --hard origin/master || ( echo Update failed. & pause & exit /b 1 )
  call npm install --omit=dev --no-audit --no-fund
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0shortcuts.ps1"
  echo.
  echo === SPX is up to date. Double-click "CFF SPX" to run it. ===
  echo Previous projects are saved in %BACKUP%
  echo.
  pause
  exit /b 0
)
