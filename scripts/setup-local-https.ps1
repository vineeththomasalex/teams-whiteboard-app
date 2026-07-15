$ErrorActionPreference = "Stop"

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$Mkcert = Get-Command mkcert -ErrorAction SilentlyContinue

if (-not $Mkcert) {
    throw "mkcert is required. Install it with 'winget install FiloSottile.mkcert' and run this command again."
}

Push-Location $ProjectRoot
try {
    & $Mkcert.Source -install
    & $Mkcert.Source `
        -cert-file localhost.pem `
        -key-file localhost-key.pem `
        localhost 127.0.0.1 ::1

    Write-Host "Created localhost.pem and localhost-key.pem." -ForegroundColor Green
    Write-Host "Start the Teams development server with: npm run start:https" -ForegroundColor Cyan
}
finally {
    Pop-Location
}
