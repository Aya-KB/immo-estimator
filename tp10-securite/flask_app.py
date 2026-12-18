"""TP10 partie A : la même prédiction servie par Flask, SANS validation des entrées.

Le modèle est chargé une seule fois au démarrage (comme l'API FastAPI) et la
transformation réutilise src.commun.construire. Aucune vérification de type :
surface="abc" fait planter pandas -> erreur 500 côté serveur.
Lancement (depuis la racine du dépôt) : python tp10-securite/flask_app.py  -> port 5050
"""
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

import joblib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from flask import Flask, jsonify, request  # noqa: E402

from src.commun import construire  # noqa: E402

MODELE = joblib.load(RACINE / "models" / "prod" / "model.pkl")   # une seule fois
app = Flask(__name__)


@app.get("/health")
def health():
    return {"statut": "ok", "cadre": "flask"}


@app.post("/predict")
def predict():
    donnees = request.get_json()                 # aucun schéma, aucun contrôle
    X, _ = construire(pd.DataFrame([donnees]))
    prix = float(np.exp(MODELE.predict(X)[0]))
    return jsonify({"prix": round(prix)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5050, debug=False)
