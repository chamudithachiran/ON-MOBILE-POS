$ErrorActionPreference = "Stop"

$keyPath = "C:\Users\user\ON-MOBILE-POS-SIGNING\update-private.pem"

$signer = Join-Path $PSScriptRoot "sign-release.cjs"

if (-not (Test-Path $keyPath -PathType Leaf)) {
    throw "Private signing key not found."
}

if (-not (Test-Path $signer -PathType Leaf)) {
    throw "Release signing tool not found."
}

$previousEncoding = $OutputEncoding

$securePassword = Read-Host "Enter release signing password" -AsSecureString

try {
    $password = [System.Net.NetworkCredential]::new(
        "", $securePassword
    ).Password

    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)

    $password | node $signer $keyPath

    if ($LASTEXITCODE -ne 0) {
        throw "Release signing failed."
    }

    Write-Host "Release signed successfully." -ForegroundColor Green
}
finally {
    $OutputEncoding = $previousEncoding

    Remove-Variable password -ErrorAction SilentlyContinue

    $securePassword.Dispose()
}