$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $python)) {
    throw "Environnement Python introuvable : $python"
}

# Prefect cherche son fichier .env dans le dossier courant. Le .env de projet
# est réservé aux secrets applicatifs; lancer Prefect depuis TEMP évite de le
# parser comme un fichier de configuration Prefect.
$env:PYTHONUTF8 = '1'
$env:PYTHONIOENCODING = 'utf-8'
$env:PREFECT_HOME = Join-Path $root 'reports\prefect\.prefect-local'
$dbPath = (Join-Path $root 'reports\prefect\prefect-local.db').Replace('\', '/')
$env:PREFECT_API_DATABASE_CONNECTION_URL = "sqlite+aiosqlite:///$dbPath"
$env:PREFECT_SERVER_ANALYTICS_ENABLED = 'false'
New-Item -ItemType Directory -Force -Path $env:PREFECT_HOME | Out-Null

Push-Location $env:TEMP
try {
    & $python (Join-Path $root 'src\flux_prefect.py')
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}
