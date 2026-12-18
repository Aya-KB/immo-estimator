# TP10 - rejoue toutes les preuves (parties A, B, C, D) et écrit les sorties dans resultats/.
# Usage (depuis n'importe où) :  powershell -ExecutionPolicy Bypass -File tp10-securite\rejouer_tp10.ps1 [-Etapes A,B,C,D]
# Ports utilisés : 5050 (Flask), 8100 (API HTTP), 8101 (brouillon), 8443 (API HTTPS),
#                  9001/9443 (espion), 8181/8182 (conteneurs).
param([string[]]$Etapes = @('A', 'B', 'C', 'D'), [string[]]$Seulement = @())

$ErrorActionPreference = 'Continue'
# avec -File, "A,B" arrive en une seule chaîne : on découpe
$Etapes = @($Etapes | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() })
$Seulement = @($Seulement | ForEach-Object { $_ -split ',' } | Where-Object { $_ } | ForEach-Object { $_.Trim() })
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$Tp = $PSScriptRoot
$Racine = Split-Path -Parent $Tp
Set-Location $Racine
$Py = Join-Path $Racine '.venv\Scripts\python.exe'
$Tmp = Join-Path $Tp 'tmp'
$Res = Join-Path $Tp 'resultats'
New-Item -ItemType Directory -Force $Tmp, $Res | Out-Null

# Secrets éphémères, générés à chaque exécution, jamais écrits dans Git.
$env:JWT_SECRET = 'tp10-' + [guid]::NewGuid().ToString('N') + [guid]::NewGuid().ToString('N')
$env:ADMIN_EMAIL = 'admin@immo.ma'
$env:ADMIN_PASSWORD = 'Adm-' + [guid]::NewGuid().ToString('N')
$env:DB_PATH = 'tp10-securite/tmp/app.db'          # jamais data/app.db
$env:PYTHONIOENCODING = 'utf-8'
$script:Lances = @()

function Stop-Arbre([int]$Id) {
    Get-CimInstance Win32_Process -Filter "ParentProcessId=$Id" | ForEach-Object { Stop-Arbre $_.ProcessId }
    Stop-Process -Id $Id -Force -ErrorAction SilentlyContinue
}

function Start-Serveur([string]$Nom, [string[]]$Arguments, [string]$UrlSante, [string]$Verify = 'True') {
    $p = Start-Process -FilePath $Py -ArgumentList $Arguments -WorkingDirectory $Racine -PassThru `
        -WindowStyle Hidden -RedirectStandardOutput "$Tmp\$Nom.out.log" -RedirectStandardError "$Tmp\$Nom.log"
    $script:Lances += $p
    if ($UrlSante) {
        if ($Verify -eq 'True') { & $Py "$Tp\attendre.py" $UrlSante } else { & $Py "$Tp\attendre.py" $UrlSante $Verify }
    }
    return $p
}

function Stop-Serveurs {
    foreach ($p in $script:Lances) { Stop-Arbre $p.Id }
    $script:Lances = @()
    Start-Sleep -Seconds 2
}

function Invoke-Preuve([string]$Nom, [string[]]$Arguments) {
    Write-Host "`n### $Nom" -ForegroundColor Cyan
    $sortie = & $Py @Arguments
    $sortie | ForEach-Object { Write-Host $_ }
    [IO.File]::WriteAllLines((Join-Path $Res "$Nom.txt"), [string[]]$sortie, [Text.UTF8Encoding]::new($false))
}

function Reset-Base { Remove-Item "$Tmp\app.db*", "$Tmp\jeton_attaques.json" -Force -ErrorAction SilentlyContinue }

try {
    if ($Etapes -contains 'A') {
        Reset-Base
        $env:LIMITE_PAR_MINUTE = '30'; $env:LIMITE_LOGIN_PAR_MINUTE = '10'
        Start-Serveur 'flask' @("$Tp\flask_app.py") 'http://127.0.0.1:5050/health' | Out-Null
        Start-Serveur 'api_8100' @('-m', 'uvicorn', 'api.main:app', '--host', '127.0.0.1', '--port', '8100') 'http://127.0.0.1:8100/health' | Out-Null
        Invoke-Preuve 'partie_a' @("$Tp\partie_a.py")
        Stop-Serveurs
    }

    if ($Etapes -contains 'B') {
        # Limite de débit relevée : on mesure le serveur, pas le limiteur (30/min ferait 95 % de 429).
        $env:LIMITE_PAR_MINUTE = '1000000'; $env:LIMITE_LOGIN_PAR_MINUTE = '1000'
        # omp = OMP_NUM_THREADS : 1 thread OpenMP par prédiction (évite la sur-souscription
        # 20 threads de requêtes x N coeurs du HistGradientBoosting). '' = valeur par défaut.
        $mesures = @(
            @{ nom = 'lent_w1'; app = @('--app-dir', 'tp10-securite', 'main_lent:app'); w = '1'; n = '10'; omp = '' },
            @{ nom = 'rapide_w1'; app = @('api.main:app'); w = '1'; n = '10'; omp = '' },
            @{ nom = 'rapide_w2'; app = @('api.main:app'); w = '2'; n = '10'; omp = '' },
            @{ nom = 'lent_w1_omp1'; app = @('--app-dir', 'tp10-securite', 'main_lent:app'); w = '1'; n = '10'; omp = '1' },
            @{ nom = 'rapide_w1_omp1'; app = @('api.main:app'); w = '1'; n = '10'; omp = '1' },
            @{ nom = 'rapide_w2_omp1'; app = @('api.main:app'); w = '2'; n = '10'; omp = '1' }
        )
        if ($Seulement.Count) { $mesures = @($mesures | Where-Object { $Seulement -contains $_.nom }) }
        foreach ($m in $mesures) {
            Reset-Base
            if ($m.omp) { $env:OMP_NUM_THREADS = $m.omp } else { Remove-Item Env:OMP_NUM_THREADS -ErrorAction SilentlyContinue }
            $arg = @('-m', 'uvicorn') + $m.app + @('--host', '127.0.0.1', '--port', '8100', '--workers', $m.w, '--log-level', 'warning')
            Start-Serveur "charge_$($m.nom)" $arg 'http://127.0.0.1:8100/health' | Out-Null
            Invoke-Preuve "charge_$($m.nom)" @("$Tp\charge.py", '--url', 'http://127.0.0.1:8100', '--clients', '20', '--requetes', $m.n, '--nom', $m.nom)
            Stop-Serveurs
        }
        Remove-Item Env:OMP_NUM_THREADS -ErrorAction SilentlyContinue
    }

    if ($Etapes -contains 'C') {
        Reset-Base
        Remove-Item "$Tmp\brouillon.log", "$Tmp\espion.log" -Force -ErrorAction SilentlyContinue
        $env:LIMITE_PAR_MINUTE = '30'; $env:LIMITE_LOGIN_PAR_MINUTE = '10'   # valeurs de production
        $cert = "$Tp\certs\client.pem"
        if (-not (Test-Path "$Tp\certs\server.pem")) {
            New-Item -ItemType Directory -Force "$Tp\certs" | Out-Null
            & $Py -m trustme -d "$Tp\certs"
        }
        Start-Serveur 'brouillon_serveur' @("$Tp\brouillon.py") '' | Out-Null
        Start-Serveur 'api_https' @('-m', 'uvicorn', 'api.main:app', '--host', '127.0.0.1', '--port', '8443',
            '--ssl-keyfile', "$Tp\certs\server.key", '--ssl-certfile', "$Tp\certs\server.pem") 'https://localhost:8443/health' $cert | Out-Null
        Start-Serveur 'espion' @('-u', "$Tp\attaques\espion.py") '' | Out-Null
        Start-Sleep -Seconds 3
        Push-Location "$Tp\attaques"
        Invoke-Preuve 'attaque_espion_client' @('ecouter.py')
        Start-Sleep -Seconds 1
        Copy-Item "$Tmp\espion.log" "$Res\attaque_espion_capture.txt"
        Invoke-Preuve 'attaque_entrees_piegees' @('entrees_piegees.py')
        Invoke-Preuve 'attaque_provoquer_erreur' @('provoquer_erreur.py')
        Invoke-Preuve 'attaque_inonder' @('inonder.py')
        Invoke-Preuve 'attaque_deviner_cle' @('deviner_cle.py')
        Pop-Location
        Stop-Serveurs
        $j = @('== brouillon (tmp/brouillon.log) ==')
        $j += Get-Content "$Tmp\brouillon.log" -Encoding UTF8 | Select-String 'cle=' | Select-Object -First 3 | ForEach-Object { $_.Line }
        $j += '== API réelle (tmp/api_https.log) =='
        foreach ($s in 'estimate status=200', 'estimate status=422', 'estimate status=429', 'login status=401', 'login status=429') { $j += Get-Content "$Tmp\api_https.log" -Encoding UTF8 | Select-String -SimpleMatch $s | Select-Object -First 1 | ForEach-Object { $_.Line } }
        [IO.File]::WriteAllLines("$Res\journaux.txt", [string[]]$j, [Text.UTF8Encoding]::new($false))
        $j | ForEach-Object { Write-Host $_ }
    }

    if ($Etapes -contains 'D') {
        $envFile = Join-Path $Tmp 'docker.env'          # hors Git (tmp/ et *.env ignorés)
        [IO.File]::WriteAllLines($envFile, [string[]]@("JWT_SECRET=$env:JWT_SECRET", "ADMIN_EMAIL=$env:ADMIN_EMAIL",
                "ADMIN_PASSWORD=$env:ADMIN_PASSWORD"), [Text.UTF8Encoding]::new($false))
        docker build -q -t immo-api:mauvais -f "$Tp\Dockerfile.mauvais" $Tp
        $d = @()
        foreach ($img in 'immo-api:mauvais', 'immo-api:1.9') {
            $d += "== docker history --no-trunc $img (lignes ENV/USER) =="
            $d += docker history --no-trunc --format '{{.CreatedBy}}' $img | Select-String -Pattern 'ENV|USER' | ForEach-Object { $_.Line }
            $d += "== docker run --rm $img printenv (filtré) =="
            $d += docker run --rm $img printenv | Select-String -Pattern 'SECRET|PASSWORD|CLE_API|ADMIN' | ForEach-Object { $_.Line }
        }
        docker rm -f tp10-mauvais tp10-sur 2>$null | Out-Null
        docker run -d --name tp10-mauvais -p 8181:8000 immo-api:mauvais | Out-Null
        docker run -d --name tp10-sur -p 8182:8000 --env-file $envFile immo-api:1.9 | Out-Null
        & $Py "$Tp\attendre.py" 'http://127.0.0.1:8181/health'
        & $Py "$Tp\attendre.py" 'http://127.0.0.1:8182/health'
        foreach ($c in 'tp10-mauvais', 'tp10-sur') {
            $d += "== $c : whoami =="
            $d += docker exec $c whoami
            $d += "== $c : touch models/prod/pirate.pkl =="
            $d += (docker exec $c sh -c 'touch models/prod/pirate.pkl && echo ECRITURE_REUSSIE: && ls -l models/prod/pirate.pkl || echo ECRITURE_REFUSEE' 2>&1 | ForEach-Object { "$_" })
        }
        [IO.File]::WriteAllLines("$Res\docker_secrets_root.txt", [string[]]$d, [Text.UTF8Encoding]::new($false))
        $d | ForEach-Object { Write-Host $_ }
        docker rm -f tp10-mauvais tp10-sur | Out-Null
        docker rmi immo-api:mauvais | Out-Null
        Remove-Item $envFile -Force
    }
}
finally {
    Stop-Serveurs
}
Write-Host "`nSorties écrites dans $Res" -ForegroundColor Green
