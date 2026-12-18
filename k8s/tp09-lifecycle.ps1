$ErrorActionPreference = 'Stop'
$ns = 'immoai-tp09-lab'
$deployment = 'frontend-lab'
try {
    kubectl delete namespace $ns --ignore-not-found=true --wait=true
    if ($LASTEXITCODE -ne 0) { throw 'Nettoyage préalable du namespace impossible.' }
    kubectl apply -f k8s/tp09-lab.yaml
    if ($LASTEXITCODE -ne 0) { throw 'Création du lab échouée.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=120s
    if ($LASTEXITCODE -ne 0) { throw 'Déploiement initial non prêt.' }

    kubectl scale "deployment/$deployment" -n $ns --replicas=4
    if ($LASTEXITCODE -ne 0) { throw 'Scale à quatre réplicas échoué.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=120s
    if ($LASTEXITCODE -ne 0) { throw 'Réplicas du scale non prêts.' }
    kubectl get pods -n $ns -o wide

    $pod = kubectl get pods -n $ns -l app=frontend-lab -o jsonpath='{.items[0].metadata.name}'
    kubectl delete pod $pod -n $ns
    if ($LASTEXITCODE -ne 0) { throw 'Suppression du pod de démonstration échouée.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=120s
    if ($LASTEXITCODE -ne 0) { throw 'Auto-réparation du pod non constatée.' }

    # Le scale x4 est déjà vérifié; revenir à deux réplicas accélère le test de rollout.
    kubectl scale "deployment/$deployment" -n $ns --replicas=2
    if ($LASTEXITCODE -ne 0) { throw 'Retour à deux réplicas échoué.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=180s
    if ($LASTEXITCODE -ne 0) { throw 'Stabilisation avant rollout échouée.' }
    kubectl set env "deployment/$deployment" -n $ns TP09_ROLLOUT=revision-2
    if ($LASTEXITCODE -ne 0) { throw 'Mise à jour roulante échouée.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=180s
    if ($LASTEXITCODE -ne 0) { throw 'Nouvelle version non prête.' }

    kubectl patch "deployment/$deployment" -n $ns --type=strategic --patch-file=k8s/tp09-image-introuvable.json
    if ($LASTEXITCODE -ne 0) { throw 'Préparation de la version invalide échouée.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=35s
    if ($LASTEXITCODE -eq 0) { throw 'La version invalide a été considérée à tort comme prête.' }
    Write-Host 'Échec attendu de la version invalide constaté.'

    kubectl rollout undo "deployment/$deployment" -n $ns
    if ($LASTEXITCODE -ne 0) { throw 'Rollback Kubernetes échoué.' }
    kubectl rollout status "deployment/$deployment" -n $ns --timeout=120s
    if ($LASTEXITCODE -ne 0) { throw 'Révision restaurée non prête.' }
    kubectl get deployment $deployment -n $ns -o wide
    Write-Host 'TP09 validé dans le namespace isolé.'
}
finally {
    kubectl delete namespace $ns --ignore-not-found=true --wait=true
}
