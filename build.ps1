param(
    [string]$TweegoPath = $env:TWEEGO_PATH
)

$ErrorActionPreference = 'Stop'

$projectDir = $PSScriptRoot
if (-not $TweegoPath) {
    $command = Get-Command tweego -CommandType Application -ErrorAction SilentlyContinue
    if ($command) {
        $TweegoPath = $command.Source
    } elseif ($env:SystemDrive) {
        # Backwards compatibility with the existing local installation.
        $TweegoPath = Join-Path "$($env:SystemDrive)\" 'tweego-2.1.1-windows-x64\tweego.exe'
    }
}
$tweego = $TweegoPath
$sourceDir = Join-Path $projectDir 'src'
$narrativeDir = Join-Path $projectDir 'narrative'
$compiler = Join-Path $projectDir 'tools/compile_narrative.py'
$outputFile = Join-Path $projectDir 'game.html'

if (-not $tweego -or -not (Test-Path -LiteralPath $tweego -PathType Leaf)) {
    throw "Tweego compiler not found. Set TWEEGO_PATH or pass -TweegoPath."
}

$buildId = [Guid]::NewGuid().ToString('N')
$dataFile = Join-Path ([IO.Path]::GetTempPath()) "westcoast-narrative-$buildId.js"
$menuFile = Join-Path ([IO.Path]::GetTempPath()) "westcoast-menu-$buildId.js"
$candidate = Join-Path $projectDir ".game-$buildId.html"
$menuBackground = Join-Path $projectDir 'assets/menu/background.png'
$menuLogo = Join-Path $projectDir 'assets/menu/logo.png'
$journeySound = Join-Path $projectDir 'assets/audio/sound/journey_sound/engine_sound.mp3'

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

    # Embed the short engine recording for decoding before playback, including local file URLs.
    if ([IO.File]::Exists($journeySound)) {
        $sound = [Convert]::ToBase64String([IO.File]::ReadAllBytes($journeySound))
        [IO.File]::AppendAllText($menuFile, "`nwindow.WestcoastJourneySound = '$sound';")
    }

    # Store alpha hit masks for the new scene sprites so local file URLs work too.
    # Browsers may forbid canvas pixel reads from images loaded via file://.
    Add-Type -AssemblyName System.Drawing
    if (-not ('WestcoastHitMask' -as [type])) {
        Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @'
using System;
using System.Drawing;
public static class WestcoastHitMask {
    public static object[] Read(string path) {
        using (var bitmap = new Bitmap(path)) {
            int width = bitmap.Width, height = bitmap.Height;
            byte[] bits = new byte[(width * height + 7) / 8];
            for (int y = 0; y < height; y++) {
                for (int x = 0; x < width; x++) {
                    if (bitmap.GetPixel(x, y).A < 24) continue;
                    int i = y * width + x;
                    bits[i / 8] |= (byte)(1 << (i % 8));
                }
            }
            return new object[] { width, height, Convert.ToBase64String(bits) };
        }
    }
}
'@
    }
    $masks = @{}
    foreach ($area in @('road', 'cafe', 'backyard')) {
        foreach ($file in Get-ChildItem -LiteralPath (Join-Path $projectDir "assets/$area") -Filter '*.png' -File) {
            if ($file.Name -match '^backg(?:round|orund)_') { continue }
            $masks["assets/$area/$($file.Name)"] = [WestcoastHitMask]::Read($file.FullName)
        }
    }
    [IO.File]::AppendAllText($menuFile, "`nwindow.WestcoastAssetMasks = " + ($masks | ConvertTo-Json -Compress) + ";")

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
