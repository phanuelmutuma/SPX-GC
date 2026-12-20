# Puts the CFF SPX shortcuts on the desktop (and removes the old "... SPX" ones).
#   CFF SPX         -> cff-spx.vbs -> tray.ps1 (stop, update, start; icon next to the clock)
#   Stop CFF SPX    -> Stop SPX.bat
#   Update CFF SPX  -> Update SPX.bat (also takes the projects from GitHub)
$win = $PSScriptRoot
$desktop = [Environment]::GetFolderPath('Desktop')
$shell = New-Object -ComObject WScript.Shell
$links = [ordered]@{ 'CFF SPX' = 'Start SPX'; 'Stop CFF SPX' = 'Stop SPX'; 'Update CFF SPX' = 'Update SPX' }
foreach ($name in $links.Keys) {
    $bat = $links[$name]
    $old = Join-Path $desktop ($bat + '.lnk')
    if (Test-Path $old) { Remove-Item $old -Force -ErrorAction SilentlyContinue }
    $l = $shell.CreateShortcut((Join-Path $desktop ($name + '.lnk')))
    $l.WorkingDirectory = Split-Path $win -Parent
    if ($name -eq 'CFF SPX') {
        # the tray program, started without a window
        $l.TargetPath = Join-Path $env:SystemRoot 'System32\wscript.exe'
        $l.Arguments = '"' + (Join-Path $win 'cff-spx.vbs') + '"'
        $l.IconLocation = (Join-Path $win 'spx.ico') + ',0'
        $l.Description = 'Stop, update and start CFF SPX (icon next to the clock)'
    } else {
        $l.TargetPath = Join-Path $win ($bat + '.bat')
        $l.Arguments = ''
    }
    $l.Save()
}
