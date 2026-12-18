# TP05 - AutoML et low-code

## Etat des livrables

- Comparaison de reference: `reports/resultats/comparaison_cv.md` (11 modeles, validation croisee).
- Recherche FLAML: `src/flaml_budget_sweep.py` et resultats dans `reports/automl/flaml_budgets/`.
- Low-code: KNIME remplace Orange car Orange est bloque par Windows Application Control sur ce poste. Le schema et les reglages du workflow sont dans `reports/knime/tp05_workflow.md`.
- Les noeuds KNIME doivent etre assembles et executes sur le poste. Aucun score KNIME n'est revendique avant cette execution.

## Lancer le workflow

1. Ouvre KNIME Analytics Platform.
2. Ajoute deux noeuds `CSV Reader`, configures sur `data/prepare/train.csv` et `data/prepare/test.csv`.
3. Assemble trois branches de regression: Linear Regression, Random Forest (Regression), Gradient Boosted Trees (Regression), puis Predictor et Numeric Scorer pour chaque branche.
4. Utilise `log_prix` comme cible et comme colonne de reference du Scorer; exclue-la des variables explicatives.
5. Execute et compare R-squared, MAE et RMSE. Enregistre le workflow sous `reports/knime/immo-tp05`.

Les chemins des CSV sont relatifs a la racine du projet. Si KNIME ne les trouve pas, selectionne-les avec le chemin complet `C:\immo\immo-estimator\data\prepare\train.csv` et l'equivalent pour `test.csv`.
