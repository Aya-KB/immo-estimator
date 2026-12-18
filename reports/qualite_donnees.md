# Qualité et nettoyage des données

Généré par `src/valider_donnees.py` (étape `valider` du pipeline DVC).

| Contrôle | Jeu versionné | Copie abîmée (avant) | Copie abîmée (après `nettoyer`) |
|---|---:|---:|---:|
| Lignes | 2000 | 2025 | 1939 |
| Valeurs manquantes | 0 | 30 | 0 |
| Doublons | 0 | 24 | 0 |
| Ville inconnue | 0 | 10 | 0 |
| Valeurs hors bornes | 0 | 23 | 0 |
| Prix/m² extrêmes (3×IQR) | 0 | 8 | 0 |
| Étage > 0 pour maison/villa/riad | 0 | 0 | 0 |

Règles appliquées par `src/commun.py::nettoyer` (fonction unique, réutilisée par l'entraînement, Orange et l'API) : suppression des doublons, villes et types inconnus, surface ou prix ≤ 0, valeurs manquantes. La cible n'est jamais utilisée pour imputer.

Le jeu versionné est simulé et propre par construction : la copie abîmée sert uniquement à prouver que le nettoyage fonctionne ; elle n'est jamais écrite dans `data/`.
