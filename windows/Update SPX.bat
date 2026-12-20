@echo off
setlocal
title Update SPX
cd /d "%~dp0.."
set "PATH=%ProgramFiles%\Git\cmd;%ProgramFiles%\nodejs;%PATH%"

echo.
echo === Updating SPX from GitHub ===
echo.
powershell -NoProfile -Command "if (Get-NetTCPConnection -LocalPort 5656 -State Listen -ErrorAction SilentlyContinue) { exit 1 }"
if errorlevel 1 (
  echo An SPX is running ^(this one, or the older SPX on this PC^).
  echo Close it first - for this SPX, close the black "SPX server" window - then run Update SPX again.
  pause & exit /b 1
)

git fetch --depth 1 origin master || ( echo Could not reach GitHub. Check the internet connection. & pause & exit /b 1 )

REM Back up this PC's projects and rundowns first: the update replaces them with the latest from GitHub.
for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set "STAMP=%%t"
set "BACKUP=%USERPROFILE%\SPX-backups\DATAROOT-%STAMP%"
echo Backing up projects to %BACKUP% ...
robocopy "DATAROOT" "%BACKUP%" /E /NFL /NDL /NJH /NJS /NP >nul

git reset --hard origin/master || ( echo Update failed. & pause & exit /b 1 )
call npm install --omit=dev --no-audit --no-fund

echo.
echo === SPX is up to date. ===
echo If SPX is running, close its window and double-click "Start SPX" again.
echo Previous projects are saved in %BACKUP%
echo.
pause
