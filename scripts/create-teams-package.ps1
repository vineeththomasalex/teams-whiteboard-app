param(
    [Parameter(Mandatory=$true)]
    [ValidateSet("dev", "prod")]
    [string]$BuildType
)

$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $PSScriptRoot
Push-Location $ProjectRoot

try {
    if ($BuildType -eq "dev") {
        Write-Host "Creating Teams app package for development..." -ForegroundColor Green
        $OutputName = "TeamsWhiteboard-Dev.zip"
        $ServerInfo = "Make sure your HTTPS server is running: npm run start:https"
        $URLInfo = "The app will use https://localhost:3000"
    }
    else {
        Write-Host "Creating Teams app package for production..." -ForegroundColor Green
        $OutputName = "TeamsWhiteboard-Prod.zip"
        $ServerInfo = "Make sure your GitHub Pages site is deployed"
        $URLInfo = "The app will use https://vineeththomasalex.github.io/teams-whiteboard-app/"
    }

    if (-not (Test-Path "dist\manifest.json")) {
        $BuildCommand = if ($BuildType -eq "dev") { "npm run build:dev" } else { "npm run build:prod" }
        throw "Build output is missing. Run '$BuildCommand' first."
    }

    if (Test-Path "teams-app-package") {
        Remove-Item "teams-app-package" -Recurse -Force
    }
    New-Item -ItemType Directory -Name "teams-app-package" | Out-Null

    Copy-Item "dist\manifest.json" "teams-app-package\"
    Copy-Item "dist\color.png" "teams-app-package\"
    Copy-Item "dist\outline.png" "teams-app-package\"

    Write-Host "Creating zip package..." -ForegroundColor Blue
    Compress-Archive -Path "teams-app-package\*" -DestinationPath $OutputName -Force

    Remove-Item "teams-app-package" -Recurse -Force

    Write-Host "Teams app package created: $OutputName" -ForegroundColor Green
    Write-Host "Contents:" -ForegroundColor Blue
    Write-Host "   - manifest.json"
    Write-Host "   - color.png"
    Write-Host "   - outline.png"
    Write-Host ""
    Write-Host "Upload $OutputName to Teams" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "IMPORTANT: $ServerInfo" -ForegroundColor Red
    Write-Host ""
    Write-Host "$URLInfo" -ForegroundColor Cyan
    Write-Host "Teams needs to be able to reach this URL!" -ForegroundColor White
}
finally {
    Pop-Location
}