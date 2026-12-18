"""Chargement du modele de production ImmoAI pour le site Flask (modele DANS le site)."""
import json
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd

RACINE = Path(__file__).resolve().parents[2]          # racine du depot immo-estimator
sys.path.insert(0, str(RACINE))
from src.commun import TYPES, VILLES, construire     # noqa: E402  meme code qu'a l'entrainement

_obj = joblib.load(RACINE / "models" / "prod" / "model.pkl")
MODELE = _obj["m"] if isinstance(_obj, dict) else _obj
META = json.loads((RACINE / "models" / "prod" / "meta.json").read_text(encoding="utf-8"))
MARGE = float(META["marge_p80"])
VERSION = f"immo-prix v{META['version_registre']} ({META['algorithme']})"
CHAMPS_NUM = ["surface", "chambres", "score_quartier", "age", "etage",
              "jardin", "parking", "piscine"]


def predire(bien: dict) -> dict:
    X, _ = construire(pd.DataFrame([bien]))
    prix = float(np.exp(MODELE.predict(X)[0]))
    arr = lambda v: int(round(v / 1000) * 1000)   # noqa: E731
    return {"prix": arr(prix), "bas": arr(prix * (1 - MARGE)),
            "haut": arr(prix * (1 + MARGE)), "version_modele": VERSION}


# Echauffement : la premiere prediction (compilation/caches) est faite au demarrage,
# pas pendant la premiere requete d'un utilisateur.
predire({"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
         "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0})
