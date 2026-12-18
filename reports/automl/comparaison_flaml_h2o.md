# Comparaison des frameworks TP5/TP6

Jeu simulé; 1 500 lignes apprentissage, 500 test. Le test est réservé à l’évaluation finale. Les algorithmes sont limités aux familles nommées dans les TP.

| Framework | Famille retenue | CV (interne) | R² DH test | MAE DH test | Erreur médiane | Durée (s) |
|---|---|---:|---:|---:|---:|---:|
| FLAML 2.8.0 | rf | 0.9381 (R² log) | 0.9126 | 252,348 | 14.1% | 30.73 |
| H2O 3.46.0.12 | GBM_2_AutoML_1_20261212_233815 | nfolds=5 | 0.9669 | 170,816 | 9.7% | 60.83 |

Ces résultats caractérisent uniquement les données simulées; ils ne valident pas les prix réels du marché.
