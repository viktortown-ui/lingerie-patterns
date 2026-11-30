[CmdletBinding()]
param(
    [switch]$SkipSmokeTest
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$projectRoot = Split-Path -Parent $PSScriptRoot
$version = [string](Get-Content -LiteralPath (Join-Path $projectRoot 'package.json') -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d{1,4}\.\d{1,4}\.\d{1,4}$') {
    throw "Invalid release version: $version"
}

$dist = Join-Path $projectRoot 'dist-desktop'
$bundleName = "LEKALO-Pattern-Studio-$version-win-x64"
$zip = Join-Path $dist "$bundleName.zip"
$expectedHash = (Get-Content -LiteralPath "$zip.sha256" -Raw).Trim()
$actualHash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash
if ($actualHash -ne $expectedHash) {
    throw "Portable ZIP checksum mismatch: $zip"
}
$portableExe = Get-Item -LiteralPath (Join-Path $dist "$bundleName\LEKALO.exe")
if ($portableExe.VersionInfo.ProductVersion -ne $version) {
    throw "Build desktop version $version before building its installer."
}

$setupPath = Join-Path $dist "$bundleName-Setup.exe"
$temp = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd('\') + '\'
$work = Join-Path $temp ("lekalo-installer-build-" + [Guid]::NewGuid().ToString('N'))
$csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'

try {
    New-Item -ItemType Directory -Path $work | Out-Null
    foreach ($file in @('LekaloInstaller.cs','LekaloInstallerSmoke.cs','app.manifest')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot $file) -Destination $work
    }
    Copy-Item -LiteralPath (Join-Path $projectRoot 'assets\icons\app-icon.ico') -Destination $work
    Copy-Item -LiteralPath $zip -Destination (Join-Path $work 'Portable.zip')
    if ((Get-FileHash -LiteralPath (Join-Path $work 'Portable.zip') -Algorithm SHA256).Hash -ne $actualHash) {
        throw 'Portable ZIP changed during the installer build.'
    }
    $utf8 = New-Object System.Text.UTF8Encoding($true)
    [System.IO.File]::WriteAllText(
        (Join-Path $work 'Version.cs'),
        "using System.Reflection;`r`n[assembly: AssemblyVersion(`"$version.0`")]`r`n[assembly: AssemblyFileVersion(`"$version.0`")]`r`n[assembly: AssemblyInformationalVersion(`"$version`")]",
        $utf8
    )

    Push-Location $work
    try {
        $compilerOptions = @(
            '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
            '/win32icon:app-icon.ico', '/win32manifest:app.manifest',
            '/reference:System.dll', '/reference:System.Core.dll', '/reference:System.Windows.Forms.dll',
            '/reference:System.IO.Compression.dll', '/reference:Microsoft.CSharp.dll'
        )
        $sources = @('LekaloInstaller.cs', 'Version.cs')
        & $csc @compilerOptions '/define:UNINSTALLER' '/out:Uninstall.exe' @sources
        if ($LASTEXITCODE -ne 0) { throw 'LEKALO uninstaller compilation failed.' }
        $resources = @('/resource:Portable.zip,LEKALO.Portable.zip', '/resource:Uninstall.exe,LEKALO.Uninstall.exe')
        & $csc @compilerOptions @resources '/out:Setup.exe' @sources
        if ($LASTEXITCODE -ne 0) { throw 'LEKALO installer compilation failed.' }
        if (-not $SkipSmokeTest) {
            & $csc @compilerOptions @resources '/main:Lekalo.WindowsInstaller.InstallerSmoke' '/out:SetupSmoke.exe' @sources 'LekaloInstallerSmoke.cs'
            if ($LASTEXITCODE -ne 0) { throw 'LEKALO installer smoke test compilation failed.' }
            $smoke = Start-Process -FilePath (Join-Path $work 'SetupSmoke.exe') -WorkingDirectory $work -PassThru -WindowStyle Hidden
            if (-not $smoke.WaitForExit(25000)) {
                $smoke.Kill()
                throw 'LEKALO installer smoke test timed out.'
            }
            if ($smoke.ExitCode -ne 0) {
                Write-Host (Get-Content -LiteralPath (Join-Path $work 'InstallerSmoke.log') -Raw)
                throw 'LEKALO installer smoke test failed.'
            }
            Write-Host (Get-Content -LiteralPath (Join-Path $work 'InstallerSmoke.log') -Raw)
        }
    }
    finally {
        Pop-Location
    }

    Copy-Item -LiteralPath (Join-Path $work 'Setup.exe') -Destination $setupPath -Force
    $setupHash = (Get-FileHash -LiteralPath $setupPath -Algorithm SHA256).Hash
    $setupHash | Set-Content -LiteralPath "$setupPath.sha256" -Encoding ASCII
    Write-Host "Installer: $setupPath"
    Write-Host "SHA256: $setupHash"
}
finally {
    $workFull = [System.IO.Path]::GetFullPath($work)
    if ($workFull.StartsWith($temp, [StringComparison]::OrdinalIgnoreCase) -and (Test-Path -LiteralPath $workFull)) {
        try {
            Remove-Item -LiteralPath $workFull -Recurse -Force
        }
        catch {
            Write-Warning "Temporary installer build files remain in $workFull"
        }
    }
}
