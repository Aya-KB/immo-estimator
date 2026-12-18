# Fiche modèle — ImmoAI Maroc

## Identification

- Registre MLflow : `immo-prix` v9
- Algorithme : boosting monotone (Histogram Gradient Boosting, TP8)
- Entraînement final : 2000 lignes nettoyées
- Source : données immobilières **simulées**; pas de transactions observées
- Variables d'entrée : 25

## Évaluation

Validation croisée à 5 plis avant entraînement final : R² DH moyen 0.9640 (écart-type 0.0073), MAE 172,850 DH, erreur relative médiane 9.5 %.

Ces résultats mesurent l'ajustement à des données simulées. Ils ne valident pas les prix du marché marocain et ne prédisent pas une vente réelle.

## Interprétabilité

SHAP global approché calculé sur 40 lignes expliquées, avec 60 lignes de référence. Les contributions sont en log-prix. Importance par permutation calculée sur des plis de validation; les 10 premières variables figurent dans `importance_permutation.csv`.

| variable         |   importance_r2_moyenne |
|:-----------------|------------------------:|
| surface          |                 1.44174 |
| ville_Casablanca |                 0.05770 |
| age              |                 0.04562 |
| ville_Rabat      |                 0.04361 |
| score_quartier   |                 0.04182 |
| type_villa       |                 0.03958 |
| ville_Oujda      |                 0.02310 |
| ville_Marrakech  |                 0.01275 |
| ville_Kenitra    |                 0.01257 |
| ville_Meknes     |                 0.00760 |

## Limites et équité

Les erreurs hors pli sont ventilées par ville et type de bien dans `erreurs_groupes.csv`. Cette ventilation décrit des écarts de performance sur des catégories immobilières; elle ne constitue pas une analyse d'équité sur des attributs protégés, absents du jeu de données. Les estimations restent indicatives et ne garantissent ni prix de vente, ni rentabilité, ni valorisation.


## Limite constatée (décembre 2026)

La contrainte de monotonie porte sur `surface`, mais la variable dérivée `surface_par_chambre` n'est pas contrainte. À nombre de chambres fixé, la courbe prix/surface de l'outil « Et si ? » peut présenter un creux local (−1,2 % mesuré entre deux points voisins pour un appartement de Casablanca). Correctif prévu : contraindre aussi `surface_par_chambre` (+1) au prochain réentraînement, puis valider par le quality gate.
