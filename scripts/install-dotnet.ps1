$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$sdkVersion = (Get-Content -LiteralPath (Join-Path $projectRoot 'global.json') -Raw | ConvertFrom-Json).sdk.version
$installDirectory = Join-Path $projectRoot '.dotnet'
$localDotnet = Join-Path $installDirectory 'dotnet.exe'

if (Test-Path -LiteralPath $localDotnet) {
    $currentVersion = & $localDotnet --version
    if ($LASTEXITCODE -eq 0 -and $currentVersion -eq $sdkVersion) {
        Write-Output ("Local .NET SDK is ready: " + $currentVersion)
        return
    }
}

$installerPath = Join-Path ([IO.Path]::GetTempPath()) ('uef-dotnet-install-' + [guid]::NewGuid().ToString('N') + '.ps1')
Invoke-WebRequest -Uri 'https://dot.net/v1/dotnet-install.ps1' -OutFile $installerPath -UseBasicParsing -TimeoutSec 60
& $installerPath -Version $sdkVersion -InstallDir $installDirectory -NoPath
if (-not (Test-Path -LiteralPath $localDotnet)) { throw 'Could not install the .NET SDK.' }
$actualVersion = & $localDotnet --version
if ($LASTEXITCODE -ne 0 -or $actualVersion -ne $sdkVersion) { throw 'Installed SDK does not match global.json.' }
Write-Output $actualVersion
