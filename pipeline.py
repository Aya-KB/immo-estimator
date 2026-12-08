import subprocess, sys, json, yaml, joblib, mlflow, mlflow.sklearn

P = yaml.safe_load(open('params.yaml'))
mlflow.set_tracking_uri('http://127.0.0.1:5000')
mlflow.set_experiment('immo-pipeline')

with mlflow.start_run(run_name='pipeline'):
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
        mlflow.sklearn.log_model(joblib.load('models/model.pkl'), name='model',
                                 registered_model_name='immo-prix')
        print(f"modele accepte (R2 {mets['r2_dh']} >= {seuil}) et enregistre")
    else:
        mlflow.set_tag('statut', 'refuse')
        raise SystemExit(f"modele refuse : R2 {mets['r2_dh']} < seuil {seuil}")
