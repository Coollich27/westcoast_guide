$buildScript = Join-Path $PSScriptRoot 'build.ps1'
$watchPaths = @('src', 'narrative', 'build.ps1', 'tools/compile_narrative.py', 'assets/menu/background.png', 'assets/menu/logo.png') |
    ForEach-Object { Join-Path $PSScriptRoot $_ }

function Get-BuildSnapshot {
    (Get-ChildItem -LiteralPath $watchPaths -File -Recurse -ErrorAction SilentlyContinue |
        Sort-Object FullName |
        ForEach-Object { "$($_.FullName)|$($_.LastWriteTimeUtc.Ticks)|$($_.Length)" }) -join "`n"
}

$previous = $null
Write-Host 'Watching src and narrative. Press Ctrl+C to stop.'
while ($true) {
    $current = Get-BuildSnapshot
    if ($current -ne $previous) {
        $previous = $current
        try {
            & $buildScript
            Write-Host 'game.html built.'
        } catch {
            Write-Warning $_.Exception.Message
        }
    }
    Start-Sleep -Milliseconds 400
}
