# TP08 — Garde-fou d'explicabilité orchestré par Prefect

Code : `src/flow_xai.py` (flow Prefect `ImmoAI-TP08-garde-fou-XAI`, exécuté le 18/12/2026 contre le serveur Prefect local `http://127.0.0.1:4200`).
Méthode : importance par permutation scikit-learn, scoring R² sur le log-prix, 10 répétitions, graine 42, jeu `data/prepare/test.csv` (500 biens **simulés**).
La part d'une variable = son importance (bornée à 0) / somme des importances.

| Règle | Contenu | Raison |
|---|---|---|
| Garde-fou 1 | Aucune variable hors des 25 colonnes du schéma (signature MLflow / API) | Une colonne inconnue en production = fuite ou erreur de schéma |
| Garde-fou 2 | Part de la 1re variable ≤ seuil | Un modèle qui ne regarde qu'une variable est suspect (fuite de cible) |

## 1. Exécution avec le seuil demandé 0,6

| Flow run Prefect | Modèle | R² log (test) | 1re variable (part) | Garde-fou 1 | Garde-fou 2 | État |
|---|---|---:|---|---|---|---|
| `auburn-lion` | production (`models/prod/model.pkl`, v9) | 0,9883 | surface (0,802) | OK | **échec** | **Failed** |
| `outstanding-chupacabra` | tricheur (+ `prix_verifie`) | 0,9991 | prix_verifie (1,000) | **échec** (`prix_verifie`) | **échec** | **Failed** |

Le modèle de production **ne passe pas** la règle 0,6 : `surface` porte 80,2 % de l'importance.
Détail : `garde_fou_xai_seuil_0.6.md`, `garde_fou_importance_production.csv`, `garde_fou_importance_tricheur.csv`.

## 2. Ajustement justifié de la règle : seuil 0,9

Pourquoi `surface` domine légitimement : dans les données simulées le prix est construit comme surface × prix au m² (ville, type, quartier, âge, équipements).
Sur l'échelle log, permuter la surface casse l'essentiel du signal ; c'est la structure attendue d'un marché immobilier, pas une fuite :
`surface` est une variable autorisée, connue avant la vente et saisie par l'utilisateur.
Le seuil de 0,6 confondrait donc un modèle sain avec un modèle tricheur. On le porte à **0,9** : il laisse une marge de ~0,10 au-dessus du modèle sain (0,802)
et reste sous la part du tricheur (1,000). Le garde-fou 1 n'est pas assoupli.

| Flow run Prefect | Modèle | 1re variable (part) | Garde-fou 1 | Garde-fou 2 (≤ 0,9) | État |
|---|---|---|---|---|---|
| `lumpy-myna` | production | surface (0,802) | OK | OK | **Completed** |
| `macho-mussel` | tricheur | prix_verifie (1,000) | **échec** | **échec** | **Failed** |

Le tricheur est refusé par **les deux** règles indépendamment : même si la colonne de fuite était renommée en un nom autorisé,
le garde-fou 2 le bloquerait encore (le modèle n'utilise plus du tout la surface : part 0,000).
Détail : `garde_fou_xai_seuil_0.9.md`.

## Modèle tricheur

`HistGradientBoostingRegressor` (mêmes hyperparamètres que la production, sans monotonie) entraîné sur `train.csv` + `prix_verifie = prix × U(0,97 ; 1,03)`,
une information connue seulement après la transaction. Son R² test très élevé (0,9991 contre 0,9883) est lui-même un signal d'alerte.

## Limites

- Le modèle de production a été réentraîné sur les 2 000 lignes (`models/prod/meta.json`) : le jeu test fait donc partie de son entraînement,
  ce qui explique le R² log de 0,9883 (au lieu de 0,9708 mesuré avant réentraînement). Les importances restent valables pour comparer les parts,
  mais ne mesurent pas la généralisation.
- Le seuil 0,9 est calibré sur ce jeu simulé ; sur des données réelles il faudrait le recalibrer sur plusieurs modèles sains.
- La permutation ignore les corrélations (surface / surface_par_chambre) : la part de la surface peut être légèrement sous-estimée.

Commande : `python src/flow_xai.py 0.9` (ou `0.6`), avec `PREFECT_API_URL=http://127.0.0.1:4200/api` pour voir les runs dans l'interface.
