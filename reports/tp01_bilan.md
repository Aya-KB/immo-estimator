# TP01 — Découverte de la boîte à outils MLOps

## Adaptation au projet

Le TP de cours utilise des transactions bancaires synthétiques. ImmoAI reprend les mêmes gestes MLOps sur son domaine immobilier : jeu de 2 000 biens simulés, comparaison de 11 régressions, suivi MLflow, registre de modèles et pipeline rejouable. Les métriques décrivent uniquement ces données synthétiques.

## Vérification des livrables

| Livrable / étape | État | Preuve ou action |
|---|---|---|
| Environnement et dépôt Git | Présent | Environnement `.venv`; dépôt Git et commits antérieurs visibles dans `git log`. |
| Jeu synthétique reproductible | Présent, adapté | `src/generer_donnees.py`; 2 000 biens au lieu des 5 000 transactions du TP source. |
| Comparaison dans MLflow | Vérifiée | Résultats CV existants et runs de comparaison visibles dans MLflow; le pipeline a été rejoué en local. |
| Modèle enregistré et alias | Vérifié | Le pipeline a créé `immo-prix` v10 après le quality gate (R² DH 0,9711 ≥ 0,90). `staging` pointe vers v10; `production` reste v9. |
| Rejeu par une commande Windows | Ajouté | `run_tp01.ps1`; démarre après lancement manuel du serveur MLflow. L’option `-RelancerComparaison` recalcule les rapports CV. |
| Captures MLflow | Facultatives si demandées par la remise | Les runs et versions sont vérifiés dans le serveur local; capturer l’interface si le professeur demande des images. |
| Compte rendu | Présent dans ce fichier | Réponses adaptées aux questions de fond ci-dessous. |

## Réponses aux questions

1. **Paramètre et métrique :** un paramètre est une configuration choisie avant l’entraînement, comme `max_depth`; une métrique est un résultat calculé après entraînement, comme `R² DH` ou `MAE DH`.
2. **Choix entre deux modèles proches :** comparer d’abord les résultats sur le même jeu de test, puis la stabilité CV, le coût d’inférence, la latence et la simplicité d’exploitation. Le temps d’entraînement seul ne suffit pas.
3. **Alias :** le service peut charger `models:/immo-prix@production`; déplacer l’alias permet de promouvoir ou restaurer une version sans modifier le code du service.
4. **Fichier `.dvc` :** il contient une empreinte, une taille et un chemin qui identifient la donnée; les octets sont conservés dans le cache/remote DVC. Git suit le pointeur, pas le CSV volumineux.
5. **Reproductibilité :** journaliser au minimum le commit Git et l’empreinte/version du jeu de données. Les versions des dépendances, paramètres, graine et environnement d’exécution complètent la trace.

## Commandes pour rejouer

Dans un premier terminal à la racine du dépôt :

```powershell
.\.venv\Scripts\mlflow.exe server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///mlflow.db --default-artifact-root ./mlartifacts
```

Dans un second terminal :

```powershell
.\run_tp01.ps1
# Pour recalculer la comparaison à 11 modèles :
.\run_tp01.ps1 -RelancerComparaison
```

La comparaison et le pipeline régénèrent des rapports et modèles locaux. Examine les changements avec `git status` avant de les conserver.
