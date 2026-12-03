$ErrorActionPreference = 'Stop'

$projectDir = $PSScriptRoot
$tweego = 'C:\tweego-2.1.1-windows-x64\tweego.exe'
$sourceDir = Join-Path $projectDir 'src'
$narrativeDir = Join-Path $projectDir 'narrative'
$compiler = Join-Path $projectDir 'tools/compile_narrative.py'
$outputFile = Join-Path $projectDir 'game.html'

if (-not (Test-Path -LiteralPath $tweego -PathType Leaf)) {
    throw "Tweego compiler not found: $tweego"
}

$buildId = [Guid]::NewGuid().ToString('N')
$dataFile = Join-Path ([IO.Path]::GetTempPath()) "westcoast-narrative-$buildId.js"
$menuFile = Join-Path ([IO.Path]::GetTempPath()) "westcoast-menu-$buildId.js"
$candidate = Join-Path $projectDir ".game-$buildId.html"
$menuBackground = Join-Path $projectDir 'assets/menu/background.png'
$menuLogo = Join-Path $projectDir 'assets/menu/logo.png'

try {
    & python -X utf8 $compiler $narrativeDir $sourceDir $dataFile
    if ($LASTEXITCODE -ne 0) {
        throw "Narrative validation failed with exit code $LASTEXITCODE"
    }

    if ([IO.File]::Exists($menuBackground)) {
        $image = [Convert]::ToBase64String([IO.File]::ReadAllBytes($menuBackground))
        [IO.File]::WriteAllText($menuFile, "window.WestcoastMenuBackground = 'data:image/png;base64,$image';")
    } else {
        Write-Warning 'assets/menu/background.png is missing. The title menu will use its CSS fallback.'
        [IO.File]::WriteAllText($menuFile, 'window.WestcoastMenuBackground = null;')
    }
    if ([IO.File]::Exists($menuLogo)) {
        $logo = [Convert]::ToBase64String([IO.File]::ReadAllBytes($menuLogo))
        [IO.File]::AppendAllText($menuFile, "`nwindow.WestcoastMenuLogo = 'data:image/png;base64,$logo';")
    }

    & $tweego --format=sugarcube-2 --output=$candidate $sourceDir $dataFile $menuFile
    if ($LASTEXITCODE -ne 0) {
        throw "Tweego compilation failed with exit code $LASTEXITCODE"
    }

    for ($attempt = 0; ; $attempt++) {
        try {
            if ([IO.File]::Exists($outputFile)) {
                [IO.File]::Replace($candidate, $outputFile, [NullString]::Value)
            } else {
                [IO.File]::Move($candidate, $outputFile)
            }
            break
        } catch [IO.IOException] {
            if ($attempt -ge 10) { throw }
            Start-Sleep -Milliseconds 100
        }
    }
} finally {
    [IO.File]::Delete($dataFile)
    [IO.File]::Delete($menuFile)
    [IO.File]::Delete($candidate)
}
