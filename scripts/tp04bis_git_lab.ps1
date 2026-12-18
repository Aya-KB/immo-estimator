param(
    [string]$DossierSortie = (Join-Path $PSScriptRoot '..\reports\tp04bis')
)

$ErrorActionPreference = 'Stop'
$Racine = Split-Path -Parent $PSScriptRoot
$Lab = Join-Path $env:TEMP ('immo-tp04bis-' + [guid]::NewGuid().ToString('N'))
if ([System.IO.Path]::IsPathRooted($DossierSortie)) {
    $DossierSortie = [System.IO.Path]::GetFullPath($DossierSortie)
} else {
    $DossierSortie = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot $DossierSortie))
}
New-Item -ItemType Directory -Force -Path $Lab, $DossierSortie | Out-Null

function Invoke-Git {
    param([string[]]$GitArgs)
    & git @GitArgs
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' ') a échoué (code $LASTEXITCODE)." }
}

Push-Location $Lab
try {
    Invoke-Git @('init', '--initial-branch=main')
    Invoke-Git @('config', 'user.name', 'TP Git local')
    Invoke-Git @('config', 'user.email', 'tp-local@example.invalid')
    Set-Content -LiteralPath 'README.md' -Value 'Atelier Git et DVC — ImmoAI' -Encoding utf8
    Set-Content -LiteralPath 'parametre.txt' -Value 'seuil=0.90' -Encoding ascii
    Set-Content -LiteralPath 'notes.md' -Value 'Version initiale' -Encoding utf8
    Invoke-Git @('add', '.')
    Invoke-Git @('commit', '-m', 'chore: premier commit atelier')
    Invoke-Git @('tag', 'v1')

    Invoke-Git @('switch', '--detach', 'v1')
    Invoke-Git @('switch', 'main')

    Invoke-Git @('switch', '-c', 'avance')
    Set-Content -LiteralPath 'avance.txt' -Value 'Etape avancee' -Encoding ascii
    Invoke-Git @('add', 'avance.txt')
    Invoke-Git @('commit', '-m', 'feat: avance rapide')
    Invoke-Git @('switch', 'main')
    Invoke-Git @('merge', '--ff-only', 'avance')

    Invoke-Git @('switch', '-c', 'feature/conflit')
    Set-Content -LiteralPath 'parametre.txt' -Value 'seuil=0.95' -Encoding ascii
    Invoke-Git @('commit', '-am', 'feat: seuil candidat')
    Invoke-Git @('switch', 'main')
    Set-Content -LiteralPath 'parametre.txt' -Value 'seuil=0.92' -Encoding ascii
    Invoke-Git @('commit', '-am', 'chore: seuil principal')
    & git merge 'feature/conflit'
    if ($LASTEXITCODE -eq 0) { throw 'Le conflit attendu ne s’est pas produit.' }
    Set-Content -LiteralPath 'parametre.txt' -Value "seuil=0.92`n# fusion vérifiée" -Encoding utf8
    Invoke-Git @('add', 'parametre.txt')
    Invoke-Git @('commit', '-m', 'merge: résolution manuelle du conflit')

    Set-Content -LiteralPath 'notes.md' -Value 'Brouillon temporaire à annuler' -Encoding utf8
    Invoke-Git @('restore', 'notes.md')
    Set-Content -LiteralPath 'annulation.txt' -Value 'Modification volontairement annulée par revert' -Encoding utf8
    Invoke-Git @('add', 'annulation.txt')
    Invoke-Git @('commit', '-m', 'test: commit à annuler')
    Invoke-Git @('revert', '--no-edit', 'HEAD')

    $Bare = Join-Path $Lab 'remote.git'
    & git init --bare --initial-branch=main $Bare
    if ($LASTEXITCODE -ne 0) { throw 'Initialisation du dépôt bare échouée.' }
    Invoke-Git @('remote', 'add', 'origin', $Bare)
    Invoke-Git @('push', '-u', 'origin', 'main', '--tags')
    $Clone = Join-Path $Lab 'clone'
    & git clone $Bare $Clone
    if ($LASTEXITCODE -ne 0) { throw 'Clone Git échoué.' }
    Push-Location $Clone
    try {
        Invoke-Git @('config', 'user.name', 'TP Git clone')
        Invoke-Git @('config', 'user.email', 'tp-clone@example.invalid')
        Set-Content -LiteralPath 'collegue.txt' -Value 'Partage distant' -Encoding ascii
        Invoke-Git @('add', 'collegue.txt')
        Invoke-Git @('commit', '-m', 'docs: ajout depuis le clone')
        Invoke-Git @('push')
    } finally { Pop-Location }
    Invoke-Git @('fetch', 'origin')
    Invoke-Git @('pull', '--ff-only', 'origin', 'main')

    Invoke-Git @('bundle', 'create', (Join-Path $DossierSortie 'atelier.bundle'), '--all')
    $Historique = & git log --oneline --graph --all --decorate
    $Historique | Set-Content -LiteralPath (Join-Path $DossierSortie 'historique.txt') -Encoding utf8
    @'
| Git | DVC |
|---|---|
| git add | dvc add crée un pointeur .dvc |
| git commit | commit du pointeur et des paramètres |
| git checkout <commit> | git checkout puis dvc checkout |
| git push / pull | dvc push / dvc pull pour les octets |
| branche/tag Git | expérience DVC / paramètres versionnés |
'@ | Set-Content -LiteralPath (Join-Path $DossierSortie 'git-dvc.md') -Encoding utf8
    Write-Host "Atelier terminé. Historique, bundle et tableau Git/DVC : $DossierSortie" -ForegroundColor Green
    Write-Host "Le dépôt temporaire est conservé pour inspection : $Lab"
} finally { Pop-Location }
