"""TP07 - Sert le modele MLflow immo-prix@production (equivalent de `mlflow models serve`).

Sur ce poste, `mlflow models serve --env-manager local` echoue avec
WinError 4551 (Windows Application Control bloque `uvicorn.exe` lance en
sous-processus). Ce script demarre exactement le meme serveur de scoring
MLflow (mlflow.pyfunc.scoring_server : /ping, /invocations, format
dataframe_records) mais dans le processus Python courant.

    set MLFLOW_TRACKING_URI=sqlite:///c:/immo/immo-estimator/mlflow.db
    python src/servir_modele_tp07.py --port 8101
"""
import argparse

import mlflow.pyfunc
import uvicorn
from mlflow.pyfunc import scoring_server

p = argparse.ArgumentParser()
p.add_argument('--model-uri', default='models:/immo-prix@production')
p.add_argument('--host', default='127.0.0.1')
p.add_argument('--port', type=int, default=8101)
a = p.parse_args()

modele = mlflow.pyfunc.load_model(a.model_uri)
app = scoring_server.init(modele)
uvicorn.run(app, host=a.host, port=a.port, log_level='info')
