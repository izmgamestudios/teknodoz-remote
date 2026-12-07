# deploy-teknodoz-remote.ps1
# Usage: powershell -ExecutionPolicy Bypass -File .\deploy-teknodoz-remote.ps1
$ErrorActionPreference = "Stop"

$RepoUrl = "https://github.com/izmgamestudios/teknodoz-remote.git"
$Branch  = "teknodoz"
$WorkDir = Join-Path $env:USERPROFILE "teknodoz-remote"

foreach ($cmd in "git", "node", "npx") {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) { throw "$cmd bulunamadi. Git ve Node.js LTS kur: winget install --id Git.Git -e; winget install --id OpenJS.NodeJS.LTS -e" }
}

# Get or update the code (sparse checkout: only deploy/remote-landing)
if (-not (Test-Path $WorkDir)) {
    git clone --depth 1 --branch $Branch --filter=blob:none --sparse $RepoUrl $WorkDir
    git -C $WorkDir sparse-checkout set deploy/remote-landing
} else {
    git -C $WorkDir fetch --depth 1 origin $Branch
    git -C $WorkDir reset --hard "origin/$Branch"
}

# Credentials: hidden input, process-scoped env only
$secure = Read-Host "Cloudflare API Token" -AsSecureString
$env:CLOUDFLARE_API_TOKEN = [System.Net.NetworkCredential]::new("", $secure).Password
$env:CLOUDFLARE_ACCOUNT_ID = Read-Host "Cloudflare Account ID"
$env:CI = "true"

try {
    Push-Location (Join-Path $WorkDir "deploy/remote-landing")
    Get-ChildItem *.js | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE) { throw "Syntax hatasi: $($_.Name)" } }
    npx -y wrangler@4 deploy
    if ($LASTEXITCODE) { throw "wrangler deploy basarisiz." }
}
finally {
    Pop-Location
    Remove-Item Env:CLOUDFLARE_API_TOKEN, Env:CLOUDFLARE_ACCOUNT_ID -ErrorAction SilentlyContinue
}

# Smoke test
foreach ($p in "/web/", "/web/paylas", "/web/izle", "/kvkk/ekran-paylasimi", "/api/share/ice") {
    try { $code = (Invoke-WebRequest "https://remote.ortakofis.org$p" -UseBasicParsing -MaximumRedirection 0).StatusCode }
    catch { $code = $_.Exception.Response.StatusCode.value__ }
    "{0,-26} {1}" -f $p, $code
}
