$ErrorActionPreference = 'Stop'

$projectDir = $PSScriptRoot
$tweego = 'C:\tweego-2.1.1-windows-x64\tweego.exe'
$sourceDir = Join-Path $projectDir 'src'
$outputFile = Join-Path $projectDir 'game.html'

if (-not (Test-Path -LiteralPath $tweego -PathType Leaf)) {
    throw "Tweego compiler not found: $tweego"
}

& $tweego --format=sugarcube-2 --output=$outputFile $sourceDir
if ($LASTEXITCODE -ne 0) {
    throw "Tweego compilation failed with exit code $LASTEXITCODE"
}
