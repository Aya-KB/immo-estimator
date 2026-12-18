# TP06 — Créer et déployer un modèle AutoML

## Vérification

| Contenu | État | Preuve |
|---|---|---|
| Comparer des frameworks AutoML | Réalisé | `src/comparer_frameworks.py` compare FLAML et H2O sur le même train/test. |
| Conserver les modèles | Réalisé | `models/automl/flaml.pkl` et modèle H2O dans `models/automl/h2o/`. |
| Enregistrer paramètres, métriques et artefacts | Code présent | Runs MLflow `immo-tp5-tp6-automl` dans le script; pour une preuve live, lancer MLflow puis rejouer le script. |
| Exposer l'inférence HTTP | Réalisé | `api/automl_compare.py`, contrats dataframe-split et routes `/flaml/invocations`, `/h2o/invocations`. |
| Mesurer la latence et gérer la panne | Réalisé | `reports/automl/latence_http.json` (20/20 réussies par service), `latence_http_indisponibilite.json` (3 erreurs attendues). |

## Résultats enregistrés

Sur le jeu simulé (1 500 lignes train, 500 test), H2O GBM a R² log 0,9680 et R² DH 0,9669; FLAML RF a R² log 0,9402 et R² DH 0,9126. Les résultats et temps d'entraînement détaillés figurent dans `reports/automl/comparaison_flaml_h2o.json`. Le benchmark HTTP consigne des médianes de 92,02 ms pour FLAML et 470,48 ms pour H2O; ces chiffres ne sont pas des garanties de production.

## Lancer sur Windows

```powershell
.\.venv\Scripts\python.exe src\comparer_frameworks.py
.\.venv\Scripts\python.exe -m uvicorn api.automl_compare:app --host 127.0.0.1 --port 8011
```

L'API de comparaison est un démonstrateur local séparé de l'API métier. Elle charge les deux artefacts; H2O nécessite Java. Arrêter le processus après la démonstration.
