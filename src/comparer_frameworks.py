"""Exécute les familles FLAML (TP5) et H2O (TP6) sur le split du projet."""
import json
import os
import sys
import time

import numpy as np
import pandas as pd
import yaml
import joblib
import mlflow
os.environ['MLFLOW_SUPPRESS_PRINTING_URL_TO_STDOUT'] = 'true'
from flaml import AutoML
import h2o
from h2o.automl import H2OAutoML
from h2o.frame import H2OFrame

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from modeles import metriques

OUT = 'reports/automl'
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
os.makedirs(OUT, exist_ok=True)
os.makedirs('logs', exist_ok=True)
os.makedirs('models/automl', exist_ok=True)
tr = pd.read_csv('data/prepare/train.csv')
te = pd.read_csv('data/prepare/test.csv')
features = [c for c in tr.columns if c != 'log_prix']
Xtr, ytr = tr[features], tr['log_prix']
Xte, yte = te[features], te['log_prix']
results = {'source_donnees': 'immobilier simulé', 'lignes_train': len(tr),
           'lignes_test': len(te), 'familles_limitees_aux_TP': True,
           'flaml': {}, 'h2o': {}}

# TP5 présente aussi lrl1, mais c'est un classifieur incompatible avec un prix continu.
# On ne conserve ici que les learners FLAML de régression forêt/arbre extra du TP.
automl = AutoML()
t0 = time.time()
automl.fit(
    X_train=Xtr, y_train=ytr,
    task='regression', metric='r2', eval_method='cv', n_splits=5,
    estimator_list=['rf', 'extra_tree'],
    time_budget=30, n_jobs=2, seed=42,
    log_file_name='logs/flaml-comparaison.log',
)
p_flaml = automl.predict(Xte)
flaml_path = 'models/automl/flaml.pkl'
joblib.dump(automl.model, flaml_path)
results['flaml'] = {
    'version': '2.8.0', 'origine': 'TP5 FLAML',
    'estimateur_retenu': str(automl.best_estimator),
    'meilleur_score_cv_r2_log': float(1 - automl.best_loss),
    'duree_s': round(time.time() - t0, 2),
    'artefact_modele': flaml_path,
    'taille_modele_octets': os.path.getsize(flaml_path),
    **metriques(yte, p_flaml),
}

# H2O TP6 : GLM, DRF, GBM et DeepLearning; ensemble exclu.
try:
    h2o.init(ip='127.0.0.1', nthreads=2, max_mem_size='1G',
             strict_version_check=False, log_level='WARN',
             enable_assertions=False)
    frame_train = H2OFrame(pd.concat([Xtr.reset_index(drop=True),
                                      ytr.rename('log_prix').reset_index(drop=True)], axis=1))
    frame_test = H2OFrame(pd.concat([Xte.reset_index(drop=True),
                                     yte.rename('log_prix').reset_index(drop=True)], axis=1))
    aml = H2OAutoML(
        max_models=8, max_runtime_secs=60, nfolds=5, seed=42,
        include_algos=['GLM', 'DRF', 'GBM', 'DeepLearning'],
        sort_metric='RMSE',
        project_name='immo_tp6_h2o',
    )
    t0 = time.time()
    aml.train(x=features, y='log_prix', training_frame=frame_train)
    p_h2o = aml.leader.predict(frame_test)['predict'].as_data_frame().iloc[:, 0].to_numpy()
    results['h2o'] = {
        'version': '3.46.0.12', 'origine': 'TP6 H2O',
        'algorithmes_autorises': ['GLM', 'DRF', 'GBM', 'DeepLearning'],
        'modele_retenu': aml.leader.model_id,
        'modeles_entraines': len(aml.leaderboard.as_data_frame()),
        'duree_s': round(time.time() - t0, 2),
        'artefact_modele': h2o.save_model(
            model=aml.leader, path=os.path.abspath('models/automl/h2o'), force=True),
        **metriques(yte, p_h2o),
    }
finally:
    if h2o.connection() is not None:
        h2o.cluster().shutdown(prompt=False)

with open(f'{OUT}/comparaison_flaml_h2o.json', 'w', encoding='utf-8') as f:
    json.dump(results, f, indent=2, ensure_ascii=False)

with open(f'{OUT}/comparaison_flaml_h2o.md', 'w', encoding='utf-8') as f:
    f.write('# Comparaison des frameworks TP5/TP6\n\n')
    f.write('Jeu simulé; 1 500 lignes apprentissage, 500 test. Le test est réservé '
            'à l’évaluation finale. Les algorithmes sont limités aux familles nommées dans les TP.\n\n')
    f.write('| Framework | Famille retenue | CV (interne) | R² DH test | MAE DH test | Erreur médiane | Durée (s) |\n')
    f.write('|---|---|---:|---:|---:|---:|---:|\n')
    f.write(f"| FLAML 2.8.0 | {results['flaml']['estimateur_retenu']} | "
            f"{results['flaml']['meilleur_score_cv_r2_log']:.4f} (R² log) | "
            f"{results['flaml']['r2_dh']:.4f} | {results['flaml']['mae_dh']:,.0f} | "
            f"{100*results['flaml']['erreur_relative_mediane']:.1f}% | {results['flaml']['duree_s']} |\n")
    f.write(f"| H2O 3.46.0.12 | {results['h2o']['modele_retenu']} | nfolds=5 | "
            f"{results['h2o']['r2_dh']:.4f} | {results['h2o']['mae_dh']:,.0f} | "
            f"{100*results['h2o']['erreur_relative_mediane']:.1f}% | {results['h2o']['duree_s']} |\n\n")
    f.write('Ces résultats caractérisent uniquement les données simulées; ils ne valident pas les prix réels du marché.\n')

# Conserve paramètres, mesures et modèles comparatifs dans MLflow, sans modifier
# le modèle `immo-prix` utilisé par l'API de production.
mlflow.set_tracking_uri('http://127.0.0.1:5000')
mlflow.set_experiment('immo-tp5-tp6-automl')
for framework in ('flaml', 'h2o'):
    record = results[framework]
    with mlflow.start_run(run_name=f"{framework}-automl-comparaison"):
        mlflow.log_params({k: str(v) for k, v in record.items()
                           if k not in ('exemples_erreurs',)})
        mlflow.log_metric('r2_dh', float(record['r2_dh']))
        mlflow.log_metric('mae_dh', float(record['mae_dh']))
        mlflow.set_tag('source_donnees', 'immobilier_simule')
        mlflow.set_tag('role', 'comparaison_tp5_tp6; hors production')
        if framework == 'flaml':
            mlflow.log_artifact(flaml_path)
        else:
            mlflow.log_artifact(record['artefact_modele'])

print(json.dumps(results, indent=2, ensure_ascii=False))
