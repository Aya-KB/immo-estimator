"""TP10 partie C : API VOLONTAIREMENT VULNÉRABLE (ne jamais déployer).

Défauts assumés, à comparer avec api/main.py :
  1. clé d'accès "admin" écrite en dur dans le code ;
  2. entrées lues comme un dict sans schéma ni bornes ;
  3. debug=True : la trace Python complète est renvoyée au client ;
  4. le journal contient la clé et les données envoyées ;
  5. HTTP en clair, aucune limite de débit.
Lancement (racine du dépôt) : python tp10-securite/brouillon.py  -> http://127.0.0.1:8101
"""
import logging
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))

import joblib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from flask import Flask, jsonify, request  # noqa: E402

from src.commun import construire  # noqa: E402

CLE_API = "admin"                                   # défaut 1 : secret en dur
JOURNAL = Path(__file__).resolve().parent / "tmp" / "brouillon.log"
JOURNAL.parent.mkdir(exist_ok=True)
logging.basicConfig(filename=JOURNAL, level=logging.INFO,
                    format="%(asctime)s %(levelname)s %(message)s")
log = logging.getLogger("brouillon")

MODELE = joblib.load(RACINE / "models" / "prod" / "model.pkl")
app = Flask(__name__)


@app.post("/predict")
def predict():
    cle = request.headers.get("X-API-Key", "")
    donnees = request.get_json(force=True)          # défaut 2 : dict sans schéma
    log.info("appel cle=%s donnees=%s", cle, donnees)   # défaut 4 : secret + données au journal
    if cle != CLE_API:
        return jsonify({"erreur": "cle invalide"}), 401
    X, _ = construire(pd.DataFrame([donnees]))
    prix = float(np.exp(MODELE.predict(X)[0]))
    return jsonify({"prix": round(prix)})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=8101, debug=True, use_reloader=False)  # défaut 3
