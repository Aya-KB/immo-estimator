# TP09 — résultat d'exécution Kubernetes

Scénario lancé le 13 décembre 2026 dans le namespace temporaire `immoai-tp09-lab`, séparé de l'application principale; le namespace a été supprimé après le contrôle.

- Déploiement initial de deux pods : prêt.
- Scale à quatre réplicas : quatre pods `Running/Ready` observés.
- Suppression d'un pod : le ReplicaSet a recréé un pod et le rollout est redevenu prêt.
- Mise à jour roulante du template : révision prête.
- Image inexistante avec `imagePullPolicy: Never` : le rollout a expiré comme attendu.
- `kubectl rollout undo` : réussite; Deployment revenu à deux pods `Ready` sur `immo-front:1.10`.
- Service de lab `ClusterIP` présent pendant la démonstration; aucun NodePort de lab ni changement au Deployment de production.

Commande reproductible : `k8s/tp09-lifecycle.ps1`. Le manifeste et le patch volontairement invalide sont dans `k8s/tp09-lab.yaml` et `k8s/tp09-image-introuvable.json`.
