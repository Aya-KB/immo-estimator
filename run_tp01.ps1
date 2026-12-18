param(
    [switch]$RelancerComparaison
)

$ErrorActionPreference = 'Stop'
$Racine = $PSScriptRoot
$Python = Join-Path $Racine '.venv\Scripts\python.exe'
Set-Location $Racine

if (-not (Test-Path -LiteralPath $Python)) {
    throw "Environnement Python introuvable : $Python"
}

if (-not (Test-NetConnection -ComputerName 127.0.0.1 -Port 5000 -InformationLevel Quiet)) {
    Write-Host 'Démarre d’abord le serveur MLflow dans un autre terminal :' -ForegroundColor Yellow
    Write-Host '.\.venv\Scripts\mlflow.exe server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///mlflow.db --default-artifact-root ./mlartifacts'
    exit 2
}

if ($RelancerComparaison) {
    Write-Host 'Comparaison des 11 modèles sur 5 plis; rapports locaux recalculés.' -ForegroundColor Cyan
    & $Python 'src\comparer_cv.py'
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
} else {
    if (-not (Test-Path 'reports\resultats\comparaison_cv.json')) {
        throw 'Résultats absents. Relance avec -RelancerComparaison.'
    }
    Write-Host 'Réutilisation des résultats CV déjà présents.' -ForegroundColor Cyan
}

Write-Host 'Exécution du pipeline, du quality gate et enregistrement du candidat MLflow.' -ForegroundColor Cyan
& $Python 'pipeline.py'
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Write-Host ''
Write-Host 'TP01 rejoué. Vérifie les expériences MLflow et le modèle enregistré.' -ForegroundColor Green
Write-Host 'Pour valider un candidat en staging : .\.venv\Scripts\python.exe src\promouvoir_modele.py --version N'
Write-Host 'La promotion en production reste une action séparée et explicite.'
