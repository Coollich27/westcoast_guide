param(
    [Parameter(Mandatory = $true)]
    [string]$Destination
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
New-Item -ItemType Directory -Path $Destination -ErrorAction Stop | Out-Null

function Install-Archive($Name, $Url) {
    $zip = Join-Path $Destination "$Name.zip"
    $folder = Join-Path $Destination $Name
    Invoke-WebRequest -UseBasicParsing -Uri $Url -OutFile $zip
    Expand-Archive -LiteralPath $zip -DestinationPath $folder
    return $folder
}

$tweegoFolder = Install-Archive 'tweego' 'https://github.com/tmedwards/tweego/releases/download/v2.1.1/tweego-2.1.1-windows-x64.zip'
$sugarcubeFolder = Install-Archive 'sugarcube' 'https://github.com/tmedwards/sugarcube-2/releases/download/v2.37.3/sugarcube-2.37.3-for-twine-2.1-local.zip'
$butlerFolder = Install-Archive 'butler' 'https://broth.itch.zone/butler/windows-amd64/LATEST/archive/default'

$tweego = Get-ChildItem -LiteralPath $tweegoFolder -Filter 'tweego.exe' -File -Recurse | Select-Object -First 1
$format = Get-ChildItem -LiteralPath $sugarcubeFolder -Filter 'format.js' -File -Recurse | Select-Object -First 1
$butler = Get-ChildItem -LiteralPath $butlerFolder -Filter 'butler.exe' -File -Recurse | Select-Object -First 1
if (-not $tweego -or -not $format -or -not $butler) {
    throw 'Required executable or story format not found in downloaded archives.'
}

# Tweego checks the storyformats directory next to its executable.
$formatFolder = Join-Path $tweego.DirectoryName 'storyformats/sugarcube-2'
New-Item -ItemType Directory -Path $formatFolder -Force | Out-Null
Copy-Item -LiteralPath $format.FullName -Destination (Join-Path $formatFolder 'format.js') -Force

$formatStdout = Join-Path $Destination 'formats.stdout.txt'
$formatStderr = Join-Path $Destination 'formats.stderr.txt'
$probe = Start-Process -FilePath $tweego.FullName -ArgumentList '--list-formats' -WindowStyle Hidden -Wait -PassThru -RedirectStandardOutput $formatStdout -RedirectStandardError $formatStderr
$formats = (Get-Content -LiteralPath $formatStdout, $formatStderr) -join "`n"
# Tweego 2.1.1 reports its format list on stderr and exits with status 1.
if ($probe.ExitCode -notin @(0, 1) -or $formats -notmatch 'sugarcube-2\s+SugarCube \(2\.37\.3\)') {
    throw "Expected SugarCube 2.37.3. Installed formats:`n$formats"
}
Write-Host $formats
& $butler.FullName version | Out-Host
if ($LASTEXITCODE -ne 0) { throw 'Butler could not start.' }

[PSCustomObject]@{ Tweego = $tweego.FullName; Butler = $butler.FullName }
