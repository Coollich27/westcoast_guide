. (Join-Path $PSScriptRoot 'build.ps1')

& $tweego --watch --format=harlowe-3 --output=$outputFile $sourceDir
if ($LASTEXITCODE -ne 0) {
    throw "Tweego watch failed with exit code $LASTEXITCODE"
}
