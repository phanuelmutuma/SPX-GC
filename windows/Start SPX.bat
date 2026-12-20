@echo off
REM Starts CFF SPX with its icon next to the clock (see tray.ps1): it stops any SPX that
REM is running, gets the latest SPX from GitHub (keeping this PC's projects), starts SPX
REM and opens the Service Rundown. The "CFF SPX" desktop shortcut does the same.
start "" wscript.exe "%~dp0cff-spx.vbs"
