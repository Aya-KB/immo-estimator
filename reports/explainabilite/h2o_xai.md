# TP08 — Explication du modèle H2O AutoML (étape 13)

Modèle expliqué : `GBM_2_AutoML_1_20261212_233815` (meilleur modèle à base d'arbres de l'AutoML du TP06).
H2O fournit des contributions SHAP natives, en **log(prix)**, avec un terme constant `BiasTerm`.

## Importance des variables (H2O `varimp`)

| Variable | Importance relative | Part |
|---|---:|---:|
| surface | 1.000 | 55.6 % |
| chambres | 0.294 | 16.3 % |
| type_villa | 0.130 | 7.2 % |
| score_quartier | 0.056 | 3.1 % |
| etage | 0.055 | 3.0 % |
| age | 0.052 | 2.9 % |
| ville_Casablanca | 0.044 | 2.5 % |
| ville_Oujda | 0.030 | 1.7 % |

## Bien témoin (appartement, Casablanca, 95 m²)

| Contribution | Log-prix |
|---|---:|
| BiasTerm (moyenne du modèle) | +13.863 |
| ville_Casablanca | +0.209 |
| surface | -0.129 |
| age | +0.090 |
| score_quartier | +0.050 |
| ville_Rabat | -0.028 |
| type_villa | -0.024 |

Vérification : BiasTerm + somme des contributions = **14.1317**  prédiction H2O = **14.1317** (log)  soit **1 371 839 DH**.

Graphique : `h2o_shap.png` (beeswarm des contributions H2O sur les 500 biens de test).

Lecture : comme pour le modèle de production (SHAP Python) et Orange, la **surface** domine, suivie de la localisation et de l'âge. Trois outils différents donnent le même diagnostic.

Note : on n'utilise pas `shap_summary_plot()` d'H2O (incompatible avec numpy 2) ; les contributions sont récupérées par `predict_contributions` et tracées avec la bibliothèque SHAP.
