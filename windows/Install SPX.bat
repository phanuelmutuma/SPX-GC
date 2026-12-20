@echo off
setlocal
title Install SPX (CFF Thika Kisii Estate)
REM One-time setup for a church Windows PC.
REM Installs Git and Node.js (if missing), downloads SPX from GitHub into C:\SPX-GC,
REM installs its packages and puts "Start SPX", "Stop SPX" and "Update SPX" shortcuts on the desktop.

set "REPO=https://github.com/phanuelmutuma/SPX-GC.git"
set "DEST=C:\SPX-GC"
set "GIT=%ProgramFiles%\Git\cmd\git.exe"
set "NPM=%ProgramFiles%\nodejs\npm.cmd"

echo.
echo === Installing SPX into %DEST% ===
echo.

where winget >nul 2>nul
if errorlevel 1 (
  echo winget is not available on this PC. Install "App Installer" from the Microsoft Store,
  echo or install Git ^(git-scm.com^) and Node.js LTS ^(nodejs.org^) by hand, then run this again.
  pause & exit /b 1
)

if not exist "%GIT%" (
  echo Installing Git...
  winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
)
if not exist "%NPM%" (
  echo Installing Node.js LTS...
  winget install --id OpenJS.NodeJS.LTS -e --silent --accept-package-agreements --accept-source-agreements
)
if not exist "%GIT%" ( echo Git did not install. Install it from git-scm.com and run this again. & pause & exit /b 1 )
if not exist "%NPM%" ( echo Node.js did not install. Install it from nodejs.org and run this again. & pause & exit /b 1 )
set "PATH=%ProgramFiles%\Git\cmd;%ProgramFiles%\nodejs;%PATH%"

if exist "%DEST%\.git" (
  echo SPX is already installed in %DEST%. Use "Update SPX" to get the latest version.
) else (
  echo Downloading SPX...
  git clone --depth 1 --single-branch --branch master "%REPO%" "%DEST%" || ( echo Download failed. & pause & exit /b 1 )
)

cd /d "%DEST%"
echo Installing packages...
call npm install --omit=dev --no-audit --no-fund || ( echo Package install failed. & pause & exit /b 1 )

echo Creating desktop shortcuts...
powershell -NoProfile -Command "$d=[Environment]::GetFolderPath('Desktop'); $s=New-Object -ComObject WScript.Shell; foreach($n in @('Start SPX','Stop SPX','Update SPX')){ $l=$s.CreateShortcut((Join-Path $d ($n+'.lnk'))); $l.TargetPath=(Join-Path '%DEST%\windows' ($n+'.bat')); $l.WorkingDirectory='%DEST%'; $l.Save() }"

echo.
echo === Done. Double-click "Start SPX" on the desktop to run it. ===
pause
