# TP02 — Pipeline MLOps simple

## Vérification des étapes

| Étape / livrable | État | Preuve |
|---|---|---|
| Paramètres externalisés | Présent | `params.yaml` sépare préparation, entraînement et validation. |
| Préparation distincte | Présent | `src/preparer.py` produit train/test; le split n’est pas refait dans `src/entrainer.py`. |
| Entraînement et évaluation distincts | Présents | `src/entrainer.py`, `src/evaluer.py`; métriques de test dans `reports/dvc/metrics.json`. |
| Pipeline DVC rejouable | Présent | `dvc.yaml` contient préparation, entraînement, évaluation et quality gate. Deux commandes `dvc repro` ont confirmé que les sorties sont à jour et réutilisées. |
| Exécutions MLflow parent/enfants | Vérifiées en live | Rejeu `run_tp01.ps1` terminé : run parent `pipeline` et runs enfants `preparer`, `entrainer`, `evaluer` dans l'expérience `immo-pipeline`. |
| Quality gate accepté/refusé | Vérifié | Avec des métriques temporaires, `R²=0.95` sort 0; `R²=0.20` sort 1 au seuil `0.90`. Le jeu courant passe à `R² DH=0.9711`. |
| `MLproject` | Exécuté | `mlflow run . --env-manager local --experiment-name immo-pipeline` a terminé préparation, entraînement et évaluation. Le quality gate a accepté R² DH=0,9711; MLflow a créé la version 11, laissée sans alias. |
| Captures MLflow et défi bonus | À produire / non tenté | Le dépôt ne contient pas les captures de runs parent/enfants et de refus; les défis du TP ne sont pas revendiqués. |

Le TP de cours illustre un classificateur de fraude; cette implémentation garde le pipeline et adapte la cible à la régression de prix simulés. Les valeurs n’évaluent pas le marché réel.

## Réponses au compte rendu

1. Le split train/test appartient à la préparation pour que l’évaluation conserve exactement les mêmes observations et n’introduise pas de fuite d’information.
2. Le parent donne une vue d’ensemble et les enfants attribuent sorties, erreurs et durées à chaque étape; cela facilite le diagnostic et la comparaison.
3. Un seuil réel se choisit selon le coût d’erreurs, le risque métier, la qualité minimale nécessaire et des validations représentatives; il ne se reprend pas arbitrairement d’un exercice.
4. Sans versionner les paramètres, les mêmes scripts peuvent produire des résultats différents et le run ne peut pas être reproduit à partir du commit seul. Les paramètres doivent être versionnés et journalisés avec les métriques.
5. L’entraînement ou la recherche d’hyperparamètres est généralement le calcul le plus coûteux. Le cache et le découpage des étapes évitent de refaire la préparation quand seules les options du modèle changent.
6. La stratification change la composition du split; un score différent compare alors des échantillons différents. Cela ne prouve pas à lui seul que le modèle est moins bon. Il faut fixer le protocole d’évaluation et vérifier qu’il correspond à l’usage visé.

## Rejeu sur Windows

```powershell
.\.venv\Scripts\dvc.exe repro
.\.venv\Scripts\mlflow.exe server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///mlflow.db --default-artifact-root ./mlartifacts
```

Dans un autre terminal, avec le serveur actif :

```powershell
.\.venv\Scripts\python.exe pipeline.py
.\.venv\Scripts\mlflow.exe run .
```
