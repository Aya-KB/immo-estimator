# Garde-fou d'explicabilité (TP08) — exécution du 2026-12-18 21:54 UTC

Flow Prefect `ImmoAI-TP08-garde-fou-XAI` (`src/flow_xai.py`). Importance par permutation (scikit-learn, scoring R² sur le log-prix, 10 répétitions, graine 42) sur le jeu test (500 biens simulés).
Règle 1 : aucune variable hors des 25 colonnes du schéma API. Règle 2 : part de la 1re variable ≤ 0.6.

## Modèle production — état Prefect : **Failed**

Message : Flow run encountered an exception: ValueError: Modèle 'production' refusé par le garde-fou XAI : part de la 1re variable <= 0.6 (surface = 0.802)

| Rang | Variable | Importance (baisse de R²) | Part |
|---:|---|---:|---:|
| 1 | surface | 1.4466 | 0.802 |
| 2 | ville_Casablanca | 0.0577 | 0.032 |
| 3 | age | 0.0555 | 0.031 |
| 4 | score_quartier | 0.0487 | 0.027 |
| 5 | ville_Rabat | 0.0471 | 0.026 |

## Modèle tricheur — état Prefect : **Failed**

Message : Flow run encountered an exception: ValueError: Modèle 'tricheur' refusé par le garde-fou XAI : variables autorisées (['prix_verifie']) ; part de la 1re variable <= 0.6 (prix_verifie = 1.000)

| Rang | Variable | Importance (baisse de R²) | Part |
|---:|---|---:|---:|
| 1 | prix_verifie | 1.9531 | 1.000 |
| 2 | surface | 0.0004 | 0.000 |
| 3 | score_quartier | 0.0001 | 0.000 |
| 4 | ville_Casablanca | 0.0000 | 0.000 |
| 5 | ville_Rabat | 0.0000 | 0.000 |
