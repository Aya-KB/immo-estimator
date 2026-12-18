$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$python = Join-Path $root '.venv\Scripts\python.exe'
$dvc = Join-Path $root '.venv\Scripts\dvc.exe'
if (-not (Test-Path -LiteralPath $python) -or -not (Test-Path -LiteralPath $dvc)) {
    throw 'Installe d’abord les dépendances du projet dans .venv.'
}

# Toutes les manipulations Git/DVC sont faites dans une copie isolée afin de
# préserver le dépôt principal, même s'il contient des changements non commités.
$lab = Join-Path $root ('.tp04-lab-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $lab | Out-Null
foreach ($folder in @('data\brut', 'src')) {
    New-Item -ItemType Directory -Path (Join-Path $lab $folder) -Force | Out-Null
}
Copy-Item (Join-Path $root 'data\brut\immobilier_simule.csv') (Join-Path $lab 'data\brut\immobilier_simule.csv')
foreach ($relative in @('src\commun.py', 'src\preparer.py', 'src\entrainer.py',
                        'src\evaluer.py', 'src\quality_gate.py', 'dvc.yaml', 'params.yaml')) {
    Copy-Item (Join-Path $root $relative) (Join-Path $lab $relative)
}

# DVC utilise le cache système par défaut sur Windows; le rediriger dans la copie.
$siteCache = Join-Path $lab '.dvc-sitecache'
New-Item -ItemType Directory -Path $siteCache | Out-Null
$oldConfigCount = $env:GIT_CONFIG_COUNT
$oldConfigKey = $env:GIT_CONFIG_KEY_0
$oldConfigValue = $env:GIT_CONFIG_VALUE_0
$oldSiteCache = $env:DVC_SITE_CACHE_DIR
try {
    $env:GIT_CONFIG_COUNT = '1'
    $env:GIT_CONFIG_KEY_0 = 'safe.directory'
    $env:GIT_CONFIG_VALUE_0 = '*'
    $env:DVC_SITE_CACHE_DIR = $siteCache

    $yamlPath = Join-Path $lab 'dvc.yaml'
    $yamlText = [IO.File]::ReadAllText($yamlPath)
    $pythonForStages = $python.Replace('\', '/')
    $yamlText = $yamlText.Replace('.\.venv\Scripts\python.exe', $pythonForStages)
    [IO.File]::WriteAllText($yamlPath, $yamlText, [Text.UTF8Encoding]::new($false))

    & git init --quiet --initial-branch=main $lab
    if ($LASTEXITCODE -ne 0) { throw 'git init a échoué dans le laboratoire temporaire.' }
    & git -C $lab config user.name 'TP04 Lab'
    & git -C $lab config user.email 'tp04-lab@example.invalid'
    Push-Location $lab
    try {
        & $python -m dvc init --quiet
        if ($LASTEXITCODE -ne 0) { throw 'dvc init a échoué.' }
        & git add dvc.yaml params.yaml data/brut/immobilier_simule.csv `
            src/commun.py src/preparer.py src/entrainer.py src/evaluer.py src/quality_gate.py .dvc .dvcignore
        if ($LASTEXITCODE -ne 0) { throw 'git add a échoué dans le laboratoire temporaire.' }
        & git commit --quiet -m 'Préparer le laboratoire isolé DVC TP04'
        if ($LASTEXITCODE -ne 0) { throw 'Commit initial du laboratoire DVC impossible.' }

        foreach ($iteration in @(260, 300, 340)) {
            & $dvc exp run --temp --name "immo-iter-$iteration" `
                --set-param "entrainement.boosting_monotone.max_iter=$iteration"
            if ($LASTEXITCODE -ne 0) { throw "L’expérience DVC max_iter=$iteration a échoué." }
        }

        $jsonLines = & $dvc exp show --json
        if ($LASTEXITCODE -ne 0) { throw 'dvc exp show --json a échoué.' }
        $experimentGroups = ($jsonLines -join "`n") | ConvertFrom-Json
        $group = $experimentGroups | Where-Object { $_.name -eq 'main' } | Select-Object -First 1
        $results = foreach ($experiment in $group.experiments) {
            $revision = $experiment.revs | Select-Object -First 1
            $data = $revision.data
            $metricProperty = $data.metrics.PSObject.Properties |
                Where-Object { $_.Name -like '*metrics.json' } | Select-Object -First 1
            $metrics = $metricProperty.Value.data
            $parameters = $data.params.'params.yaml'.data
            [pscustomobject]@{
                experience = $experiment.name
                max_iter = $parameters.entrainement.boosting_monotone.max_iter
                r2_dh = $metrics.r2_dh
                r2_log = $metrics.r2_log
                mae_dh = $metrics.mae_dh
                erreur_relative_mediane = $metrics.erreur_relative_mediane
                marge_p80 = $metrics.marge_p80
            }
        }
    } finally {
        Pop-Location
    }
} finally {
    if ($null -eq $oldConfigCount) { Remove-Item Env:GIT_CONFIG_COUNT -ErrorAction SilentlyContinue } else { $env:GIT_CONFIG_COUNT = $oldConfigCount }
    if ($null -eq $oldConfigKey) { Remove-Item Env:GIT_CONFIG_KEY_0 -ErrorAction SilentlyContinue } else { $env:GIT_CONFIG_KEY_0 = $oldConfigKey }
    if ($null -eq $oldConfigValue) { Remove-Item Env:GIT_CONFIG_VALUE_0 -ErrorAction SilentlyContinue } else { $env:GIT_CONFIG_VALUE_0 = $oldConfigValue }
    if ($null -eq $oldSiteCache) { Remove-Item Env:DVC_SITE_CACHE_DIR -ErrorAction SilentlyContinue } else { $env:DVC_SITE_CACHE_DIR = $oldSiteCache }
}

$reportDir = Join-Path $root 'reports\dvc'
New-Item -ItemType Directory -Path $reportDir -Force | Out-Null
$results = @($results | Sort-Object { [int]$_.max_iter })
$results | Export-Csv (Join-Path $reportDir 'tp04_experiences.csv') -NoTypeInformation -Encoding UTF8
$markdown = @(
    '# TP04 — expériences DVC',
    '',
    'Exécutions dans un dépôt Git/DVC temporaire isolé; le worktree principal reste intact.',
    '',
    '| max_iter | R² DH | R² log | MAE DH | Erreur relative médiane | Marge P80 |',
    '|---:|---:|---:|---:|---:|---:|'
)
foreach ($row in $results) {
    $markdown += ('| {0} | {1:N4} | {2:N4} | {3:N0} | {4:P2} | {5:P2} |' -f `
        $row.max_iter, $row.r2_dh, $row.r2_log, $row.mae_dh,
        $row.erreur_relative_mediane, $row.marge_p80)
}
$markdown += ''
$markdown += "Laboratoire conservé pour inspection : ``$lab``."
[IO.File]::WriteAllLines((Join-Path $reportDir 'tp04_experiences.md'), $markdown, [Text.UTF8Encoding]::new($false))
Write-Host "Rapports DVC enregistrés dans $reportDir" -ForegroundColor Green
