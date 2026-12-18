# Workflow KNIME TP05 - comparaison de modeles

Orange est remplace par KNIME pour cette comparaison. Le schema ci-dessous se construit dans KNIME Analytics Platform et utilise les jeux deja prepares par le projet.

## Fichiers d'entree

- Entrainement: `data/prepare/train.csv`
- Test: `data/prepare/test.csv`
- Cible numerique: `log_prix`

Les deux CSV sont deja nettoyes et encodes en colonnes numeriques (villes et types de bien en indicatrices). Ne pas remettre `log_prix` dans les variables explicatives.

## Schema des noeuds

```text
train.csv --> Linear Regression Learner --model--> Regression Predictor ----------> Numeric Scorer
 test.csv -----------------------------------------> Regression Predictor

train.csv --> Random Forest Learner (Regression) --model--> Random Forest Predictor --> Numeric Scorer
 test.csv -------------------------------------------------> Random Forest Predictor

train.csv --> Gradient Boosted Trees Learner (Regression) --model--> GBT Predictor --> Numeric Scorer
 test.csv ----------------------------------------------------------> GBT Predictor
```

Dans chaque branche, connecte le modele appris a son Predictor et la sortie de `test.csv` a l'entree donnees de ce Predictor. Utilise un seul noeud CSV Reader pour le test et relie-le aux trois Predictors. Envoie la sortie predite dans son Numeric Scorer. La branche lineaire utilise `Regression Predictor`; les deux branches d'arbres utilisent leurs Predictors specialises.

## Configuration

1. Dans chaque `CSV Reader`, choisis le fichier correspondant. Active la premiere ligne comme noms de colonnes et detecte les colonnes comme numeriques.
2. Dans les trois Learners, choisis `log_prix` comme colonne cible. Exclue cette colonne des variables explicatives.
3. Dans chaque Predictor, garde le nom de prediction par defaut.
4. Dans chaque `Numeric Scorer`, choisis `log_prix` comme colonne de reference et `Prediction (log_prix)` (ou le nom produit par le Predictor) comme prediction.
5. Execute les noeuds. Compare R-squared, MAE et RMSE dans les trois Scorers.
6. Enregistre le workflow KNIME dans `reports/knime/immo-tp05` depuis KNIME avec `File > Save As` ou `Export KNIME Workflow`.

Les noeuds `Random Forest Learner (Regression)` et `Gradient Boosted Trees Learner (Regression)`, ainsi que leurs Predictors, peuvent demander l'extension KNIME Ensemble Learning Wrappers. Si KNIME la propose comme manquante, installe-la depuis `File > Install KNIME Extensions`, puis redemarre KNIME.

## Lecture des resultats

La cible est `log_prix`, donc les scores sont exprimes sur l'echelle logarithmique, pas en dirhams. Les resultats KNIME sont une validation de workflow low-code; ils ne remplacent pas les scores FLAML ni les mesures metier en DH du projet. Aucun score KNIME n'est declare avant execution dans KNIME.
