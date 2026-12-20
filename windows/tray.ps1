# CFF SPX tray: runs SPX without a black window and keeps an icon next to the clock.
# Started by the "CFF SPX" desktop shortcut (through cff-spx.vbs, so no window flashes).
#   1. stops any SPX that is running (also an older SPX holding the port)
#   2. gets the latest SPX from GitHub, keeping this PC's projects and rundowns
#   3. starts SPX hidden and opens the Service Rundown
# Right-click the icon: Open Service Rundown / Restart (stop, update, start) / Stop / Show log.
# Written for Windows PowerShell 5.1.

$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing

$Win     = $PSScriptRoot
$Root    = Split-Path $Win -Parent
$Port    = 5656
$Rundown = 'http://localhost:5656/gc/CFF%20Thika%20Kisii%20Estate/Service%20Rundown'
$LogDir  = Join-Path $Root 'LOG'
if (-not (Test-Path $LogDir)) { New-Item -ItemType Directory -Path $LogDir | Out-Null }
$TrayLog = Join-Path $LogDir 'cff-spx-tray.log'
$OutLog  = Join-Path $LogDir 'cff-spx-server.log'
$ErrLog  = Join-Path $LogDir 'cff-spx-server-errors.log'
$env:PATH = "$env:ProgramFiles\Git\cmd;$env:ProgramFiles\nodejs;$env:PATH"

function Log([string]$msg) {
    $line = (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '  ' + $msg
    try { Add-Content -Path $TrayLog -Value $line -Encoding UTF8 } catch { }
}

# ---- only one tray at a time: clicking CFF SPX again closes the running one (and its
# SPX) so this one can stop, update and start afresh ----
$created = $false
$mutex = [System.Threading.Mutex]::new($true, 'Local\CFF-SPX-Tray', [ref]$created)
if (-not $created) {
    Log 'CFF SPX clicked while running: closing the running copy to restart'
    Get-CimInstance Win32_Process -Filter "Name='powershell.exe'" -ErrorAction SilentlyContinue |
        Where-Object { $_.CommandLine -like '*tray.ps1*' -and $_.ProcessId -ne $PID } |
        ForEach-Object { & taskkill.exe /F /T /PID $_.ProcessId 2>&1 | Out-Null }
    try { [void]$mutex.WaitOne(10000) }                     # the closed copy leaves the mutex behind
    catch [System.Threading.AbandonedMutexException] { }    # ...which counts as ours now
}

# ---- the icon ----
$icon = New-Object System.Windows.Forms.NotifyIcon
try { $icon.Icon = New-Object System.Drawing.Icon (Join-Path $Win 'spx.ico') }
catch { $icon.Icon = [System.Drawing.SystemIcons]::Application }
$icon.Text = 'CFF SPX'
$icon.Visible = $true

function Pump { [System.Windows.Forms.Application]::DoEvents() }
function Note([string]$title, [string]$text, [string]$kind = 'Info') {
    Log ($title + ': ' + $text)
    $icon.ShowBalloonTip(4000, $title, $text, [System.Windows.Forms.ToolTipIcon]::$kind)
    Pump
}
function SetStatus([string]$text) {
    $script:statusItem.Text = $text
    $t = 'CFF SPX - ' + $text
    if ($t.Length -gt 63) { $t = $t.Substring(0, 63) }   # tray tooltips are limited to 63 characters
    $icon.Text = $t
    Pump
}

# ---- menu ----
$menu = New-Object System.Windows.Forms.ContextMenuStrip
$script:statusItem = $menu.Items.Add('Starting...')
$script:statusItem.Enabled = $false
[void]$menu.Items.Add('-')
$openItem    = $menu.Items.Add('Open Service Rundown')
$restartItem = $menu.Items.Add('Restart (stop, update, start)')
$stopItem    = $menu.Items.Add('Stop CFF SPX')
[void]$menu.Items.Add('-')
$logItem     = $menu.Items.Add('Show log')
$openItem.Font = New-Object System.Drawing.Font($openItem.Font, [System.Drawing.FontStyle]::Bold)
$icon.ContextMenuStrip = $menu

# ---- steps ----
$script:server   = $null    # the node process we started
$script:stopping = $false   # true while we stop SPX ourselves (no "stopped unexpectedly" warning)

function Run-Quiet([string]$exe, [string[]]$arguments) {
    # runs a command without a window, logs its output, returns its exit code
    $out = & $exe @arguments 2>&1
    $code = $LASTEXITCODE
    if ($out) { Log (($out | Out-String).Trim()) }
    return $code
}

function Stop-Server {
    $script:stopping = $true
    if ($script:server -and -not $script:server.HasExited) {
        Log 'Stopping SPX'
        & taskkill.exe /F /T /PID $script:server.Id 2>&1 | Out-Null
    }
    $script:server = $null
    # anything else on the port (an SPX started another way, or an older SPX)
    $code = Run-Quiet 'powershell.exe' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Win 'free-port.ps1'), '-Port', "$Port", '-All')
    return ($code -eq 0)
}

function Update-Spx {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { return 'Git is not installed - using the version on this PC.' }
    Push-Location $Root
    try {
        if ((Run-Quiet 'git' @('fetch', '--depth', '1', 'origin', 'master')) -ne 0) { return 'No internet - using the version on this PC.' }
        $old = (& git rev-parse HEAD).Trim()
        $new = (& git rev-parse origin/master).Trim()
        $changed = $false
        if ($old -ne $new) {
            # keep this PC's projects and rundowns: back them up, update, put them back
            $data   = Join-Path $Root 'DATAROOT'
            $backup = Join-Path $env:USERPROFILE ('SPX-backups\DATAROOT-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
            & robocopy.exe $data $backup /E /NFL /NDL /NJH /NJS /NP | Out-Null
            if ($LASTEXITCODE -ge 8) { return 'Could not back up the projects - not updating.' }
            Log ('Projects backed up to ' + $backup)
            if ((Run-Quiet 'git' @('reset', '--hard', 'origin/master')) -ne 0) { return 'Update failed - using the version on this PC (see Show log).' }
            & robocopy.exe $backup $data /E /NFL /NDL /NJH /NJS /NP | Out-Null
            if ($LASTEXITCODE -ge 8) { Log ('Could not put the projects back - they are in ' + $backup) }
            & git diff --quiet $old HEAD -- package.json package-lock.json
            $changed = ($LASTEXITCODE -ne 0)
        }
        if ($changed -or -not (Test-Path 'node_modules')) {
            SetStatus 'Installing packages...'
            Run-Quiet 'npm.cmd' @('install', '--omit=dev', '--no-audit', '--no-fund') | Out-Null
        }
        if ($old -ne $new) { return 'Updated to the latest version.' }
        return 'Already up to date.'
    } finally { Pop-Location }
}

function Test-PortOpen {
    return [bool](Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Start-Server {
    $node = Get-Command node -ErrorAction SilentlyContinue
    if (-not $node) { Note 'CFF SPX' 'Node.js is not installed. Run Install SPX again.' 'Error'; SetStatus 'Not running (Node.js missing)'; return $false }
    $script:stopping = $false
    $script:server = Start-Process -FilePath $node.Source -ArgumentList 'server.js' -WorkingDirectory $Root `
        -WindowStyle Hidden -PassThru -RedirectStandardOutput $OutLog -RedirectStandardError $ErrLog
    Log ('SPX started, process ' + $script:server.Id)
    for ($i = 0; $i -lt 60; $i++) {          # wait up to 30 seconds for SPX to answer
        if (Test-PortOpen) { return $true }
        if ($script:server.HasExited) { break }
        Start-Sleep -Milliseconds 500; Pump
    }
    return (Test-PortOpen)
}

function Go([bool]$openBrowser) {
    $openItem.Enabled = $false; $restartItem.Enabled = $false; $stopItem.Enabled = $false
    try {
        SetStatus 'Stopping the old SPX...'
        if (-not (Stop-Server)) {
            SetStatus 'Not running (port 5656 busy)'
            Note 'CFF SPX cannot start' 'Another program keeps using port 5656. Right-click the icon and choose Show log.' 'Error'
            return
        }
        SetStatus 'Getting the latest version...'
        $msg = Update-Spx
        Log $msg
        Run-Quiet 'powershell.exe' @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $Win 'shortcuts.ps1')) | Out-Null
        SetStatus 'Starting...'
        if (Start-Server) {
            SetStatus 'Running'
            Note 'CFF SPX is running' $msg
            if ($openBrowser) { Start-Process $Rundown }
        } else {
            SetStatus 'Not running (could not start)'
            Note 'CFF SPX could not start' 'Right-click the icon and choose Show log.' 'Error'
        }
    } finally {
        $openItem.Enabled = $true; $restartItem.Enabled = $true; $stopItem.Enabled = $true
    }
}

function Quit {
    Stop-Server | Out-Null
    $watch.Stop()
    $icon.Visible = $false
    $icon.Dispose()
    [System.Windows.Forms.Application]::Exit()
}

# ---- menu actions ----
$openItem.add_Click({ Start-Process $Rundown })
$icon.add_DoubleClick({ Start-Process $Rundown })
$restartItem.add_Click({ Go $false })
$stopItem.add_Click({ Log 'Stop chosen from the menu'; Quit })
$logItem.add_Click({
    $all = Join-Path $LogDir 'cff-spx-log.txt'
    $parts = @()
    foreach ($f in @($TrayLog, $ErrLog, $OutLog)) {
        if (Test-Path $f) { $parts += ('===== ' + (Split-Path $f -Leaf) + ' ====='); $parts += (Get-Content $f -Tail 80) }
    }
    Set-Content -Path $all -Value $parts -Encoding UTF8
    Start-Process notepad.exe $all
})

# ---- watch SPX: warn if it stops by itself ----
$watch = New-Object System.Windows.Forms.Timer
$watch.Interval = 3000
$watch.add_Tick({
    if ($script:server -and -not $script:stopping -and $script:server.HasExited) {
        $script:server = $null
        SetStatus 'Stopped unexpectedly'
        Note 'CFF SPX stopped' 'SPX stopped unexpectedly. Right-click the icon and choose Restart.' 'Warning'
    }
})

# ---- go ----
try {
    Log '---- CFF SPX tray started ----'
    $icon.ShowBalloonTip(3000, 'CFF SPX', 'Starting... the Service Rundown opens when SPX is ready.', [System.Windows.Forms.ToolTipIcon]::Info)
    Pump
    Go $true
    $watch.Start()
    [System.Windows.Forms.Application]::Run()
} catch {
    Log ('Error: ' + $_.Exception.Message)
    [System.Windows.Forms.MessageBox]::Show('CFF SPX stopped because of an error:' + "`n`n" + $_.Exception.Message, 'CFF SPX') | Out-Null
    Stop-Server | Out-Null
    $icon.Visible = $false
} finally {
    $icon.Dispose()
    try { $mutex.ReleaseMutex() } catch { }
}
