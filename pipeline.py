import os
import subprocess, sys, json, yaml, joblib, mlflow, mlflow.sklearn
from contextlib import nullcontext
import pandas as pd

P = yaml.safe_load(open('params.yaml'))
mlflow.set_tracking_uri('http://127.0.0.1:5000')
is_mlflow_project_run = bool(os.environ.get('MLFLOW_RUN_ID'))
if not is_mlflow_project_run:
    mlflow.set_experiment('immo-pipeline')

# types que nous avons examines et acceptons : modeles entraines par ce pipeline
TYPES_SURS = ['sklearn.ensemble._hist_gradient_boosting.predictor.TreePredictor']

parent_run = nullcontext() if is_mlflow_project_run else mlflow.start_run(run_name='pipeline')
with parent_run:
    for etape in ['preparer', 'entrainer', 'evaluer']:
        with mlflow.start_run(run_name=etape, nested=True):
            subprocess.run([sys.executable, f'src/{etape}.py'], check=True)
    mets = json.load(open('reports/metrics.json'))
    algo = P['entrainement']['algorithme']
    mlflow.log_params({**P['preparation'], 'algorithme': algo,
                       **P['entrainement'].get(algo, {})})
    mlflow.log_metrics(mets)
    mlflow.log_artifact('reports/predictions.png')
    mlflow.log_artifact('params.yaml')
    seuil = P['validation']['seuil_r2_dh']
    if mets['r2_dh'] >= seuil:
        exemple = pd.read_csv('data/prepare/test.csv').drop(columns='log_prix').head(3)
        mlflow.sklearn.log_model(joblib.load('models/model.pkl'), name='model',
                                 input_example=exemple,
                                 skops_trusted_types=TYPES_SURS,
                                 registered_model_name='immo-prix')
        print(f"modele accepte (R2 {mets['r2_dh']} >= {seuil}) et enregistre")
    else:
        mlflow.set_tag('statut', 'refuse')
        raise SystemExit(f"modele refuse : R2 {mets['r2_dh']} < seuil {seuil}")
