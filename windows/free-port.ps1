# Frees SPX's port before Start SPX runs the server.
#   exit 0 = the port is free (or was freed)
#   exit 2 = this SPX is already running (nothing closed)
#   exit 1 = something keeps holding the port and could not be stopped
# With -All (Stop SPX, Update SPX) this SPX is stopped too.
# With -Tray (Stop CFF SPX, Update CFF SPX) the CFF SPX tray icon is closed first.
param([int]$Port = 5656, [switch]$All, [switch]$Tray)

if ($Tray) {
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*tray.ps1*' -and $_.ProcessId -ne $PID } |
        ForEach-Object { & taskkill.exe /F /PID $_.ProcessId 2>&1 | Out-Null }
}

function Get-PortHolder {
    $c = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($c) { Get-CimInstance Win32_Process -Filter ("ProcessId=" + $c.OwningProcess) -ErrorAction SilentlyContinue }
}

function Stop-Tree([int]$ProcessId) {
    & taskkill.exe /F /T /PID $ProcessId 2>&1 | Out-Null
}

function Get-Folder($proc) {
    if ($proc -and $proc.ExecutablePath) { Split-Path -Parent $proc.ExecutablePath } else { '' }
}

$p = Get-PortHolder
if (-not $p) { exit 0 }

function Test-ThisSpx($proc) { $proc.Name -eq 'node.exe' -and $proc.CommandLine -like '*server.js*' }

# This SPX (node server.js) is already running: leave it alone, unless asked to stop it.
if ((Test-ThisSpx $p) -and -not $All) { exit 2 }

Write-Host ''
if (Test-ThisSpx $p) { Write-Host '  Stopping SPX...' }
else { Write-Host ('  Port ' + $Port + ' is in use by ' + $p.Name + ' (another SPX?).') }
if ($p.ExecutablePath) { Write-Host ('  Location: ' + $p.ExecutablePath) }

for ($try = 1; $try -le 6; $try++) {
    Write-Host ('  Closing it (try ' + $try + ' of 6)...')

    # A launcher in the same folder (or the same program) that restarts it: close that too.
    $parent = Get-CimInstance Win32_Process -Filter ("ProcessId=" + $p.ParentProcessId) -ErrorAction SilentlyContinue
    $folder = Get-Folder $p
    if ($parent -and $folder -and (Get-Folder $parent) -eq $folder) { Stop-Tree $parent.ProcessId }

    # Every other copy of the same program (it may be waiting to reopen); not for node,
    # which other programs on this PC may use.
    if ($p.ExecutablePath -and -not (Test-ThisSpx $p)) {
        Get-CimInstance Win32_Process -ErrorAction SilentlyContinue |
            Where-Object { $_.ExecutablePath -eq $p.ExecutablePath -and $_.ProcessId -ne $p.ProcessId } |
            ForEach-Object { Stop-Tree $_.ProcessId }
    }
    Stop-Tree $p.ProcessId

    Start-Sleep -Seconds 3
    $p = Get-PortHolder
    if (-not $p) { Write-Host '  Done - the port is free.'; exit 0 }
    if ((Test-ThisSpx $p) -and -not $All) { exit 2 }
}

# Still there: it is probably a Windows service that Windows restarts.
$svc = Get-CimInstance Win32_Service -ErrorAction SilentlyContinue | Where-Object { $_.ProcessId -eq $p.ProcessId } | Select-Object -First 1
if ($svc) {
    Write-Host ('  It is the Windows service "' + $svc.DisplayName + '". Stopping it and turning off its automatic start...')
    try {
        Stop-Service -Name $svc.Name -Force -ErrorAction Stop
        Set-Service -Name $svc.Name -StartupType Disabled -ErrorAction Stop
        Start-Sleep -Seconds 2
        if (-not (Get-PortHolder)) { Write-Host '  Done - the service is stopped and will not start again.'; exit 0 }
    } catch {
        Write-Host '  Windows needs administrator rights for that:'
        Write-Host '  right-click "CFF SPX" and choose "Run as administrator" once.'
    }
}

Write-Host ''
Write-Host ('  ' + $p.Name + ' keeps reopening on port ' + $Port + '.')
Write-Host '  Remove it from Task Manager - Startup apps, or uninstall the older SPX,'
Write-Host '  then double-click "CFF SPX" again.'
exit 1
