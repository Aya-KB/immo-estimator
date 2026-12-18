"""Endpoint Flask TP10 de comparaison locale; ne pas exposer sur un réseau."""
import hmac
import os
import uuid
from pathlib import Path

import joblib
import pandas as pd
from flask import Flask, g, jsonify, request


ROOT = Path(__file__).resolve().parents[1]
TOKEN = os.getenv("TP10_BEARER_TOKEN", "")
if len(TOKEN) < 24:
    raise RuntimeError("Définir TP10_BEARER_TOKEN (24 caractères minimum) avant le lancement")

MODEL = joblib.load(ROOT / "models/prod/model.pkl")
TRAIN = pd.read_csv(ROOT / "data/prepare/train.csv", nrows=1)
FEATURES = [column for column in TRAIN.columns if column != "log_prix"]

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 1_000_000


@app.before_request
def assign_request_id():
    try:
        g.request_id = str(uuid.UUID(request.headers.get("X-Request-ID", "")))
    except (ValueError, AttributeError):
        g.request_id = str(uuid.uuid4())


@app.after_request
def expose_request_id(response):
    response.headers["X-Request-ID"] = getattr(g, "request_id", str(uuid.uuid4()))
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    return response


@app.errorhandler(413)
def too_large(_error):
    return jsonify(detail="Corps de requête trop volumineux"), 413


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/invocations")
def invocations():
    authorization = request.headers.get("Authorization", "")
    supplied = authorization[7:] if authorization.startswith("Bearer ") else ""
    if not hmac.compare_digest(supplied, TOKEN):
        return jsonify(detail="Authentification requise"), 401
    if not request.is_json:
        return jsonify(detail="Content-Type application/json requis"), 415
    body = request.get_json(silent=True)
    if not isinstance(body, dict) or set(body) != {"dataframe_split"}:
        return jsonify(detail="Corps attendu: dataframe_split"), 422
    split = body["dataframe_split"]
    if not isinstance(split, dict) or set(split) != {"columns", "data"}:
        return jsonify(detail="dataframe_split doit contenir columns et data"), 422
    if split["columns"] != FEATURES:
        return jsonify(detail="Colonnes non conformes au modèle"), 422
    rows = split["data"]
    if not isinstance(rows, list) or not 1 <= len(rows) <= 100:
        return jsonify(detail="Fournir de 1 à 100 lignes"), 422
    try:
        frame = pd.DataFrame(rows, columns=FEATURES).astype(float)
    except (TypeError, ValueError):
        return jsonify(detail="Valeurs numériques invalides"), 422
    if not frame.map(lambda value: pd.notna(value) and abs(value) != float("inf")).all().all():
        return jsonify(detail="Valeurs manquantes ou infinies interdites"), 422
    predictions = MODEL.predict(frame).tolist()
    return jsonify(predictions_log_prix=predictions)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8020, debug=False)
