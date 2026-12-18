"""Endpoints locaux de TP pour comparer FLAML et H2O; jamais utilisés par l'API produit."""
from pathlib import Path

import h2o
import joblib
import pandas as pd
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict
from h2o.frame import H2OFrame


ROOT = Path(__file__).resolve().parents[1]
app = FastAPI(title='ImmoAI TP06 AutoML comparison', docs_url=None, redoc_url=None)
flaml_model = None
h2o_model = None
features = None


class SplitPayload(BaseModel):
    model_config = ConfigDict(extra='forbid')
    columns: list[str]
    data: list[list[float | int | None]]


class Invocation(BaseModel):
    model_config = ConfigDict(extra='forbid')
    dataframe_split: SplitPayload


@app.on_event('startup')
def load_models():
    global flaml_model, h2o_model, features
    flaml_path = ROOT / 'models/automl/flaml.pkl'
    h2o_dir = ROOT / 'models/automl/h2o'
    if not flaml_path.is_file() or not h2o_dir.is_dir():
        raise RuntimeError('Exécuter src/comparer_frameworks.py pour créer les artefacts TP06.')
    flaml_model = joblib.load(flaml_path)
    test = pd.read_csv(ROOT / 'data/prepare/test.csv')
    features = [c for c in test.columns if c != 'log_prix']
    h2o.init(ip='127.0.0.1', nthreads=2, max_mem_size='1G',
             strict_version_check=False, log_level='WARN', enable_assertions=False)
    candidates = sorted(p for p in h2o_dir.iterdir() if p.is_file())
    if not candidates:
        raise RuntimeError('Modèle H2O sauvegardé absent de models/automl/h2o.')
    h2o_model = h2o.load_model(str(candidates[-1]))


@app.on_event('shutdown')
def stop_h2o():
    if h2o.connection() is not None:
        h2o.cluster().shutdown(prompt=False)


def frame_from(payload):
    split = payload.dataframe_split
    if split.columns != features:
        raise HTTPException(422, 'Colonnes non conformes au contrat du modèle.')
    try:
        return pd.DataFrame(split.data, columns=split.columns).astype(float)
    except (TypeError, ValueError) as exc:
        raise HTTPException(422, 'Valeurs numériques invalides.') from exc


@app.get('/health')
def health():
    return {'status': 'ok', 'flaml_loaded': flaml_model is not None,
            'h2o_loaded': h2o_model is not None, 'features': len(features or [])}


@app.post('/flaml/invocations')
def invoke_flaml(payload: Invocation):
    frame = frame_from(payload)
    return {'predictions_log_prix': flaml_model.predict(frame).tolist()}


@app.post('/h2o/invocations')
def invoke_h2o(payload: Invocation):
    frame = frame_from(payload)
    result = h2o_model.predict(H2OFrame(frame))['predict'].as_data_frame().iloc[:, 0]
    return {'predictions_log_prix': result.tolist()}
