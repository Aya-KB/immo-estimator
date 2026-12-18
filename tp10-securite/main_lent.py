"""TP10 partie B : version LENTE de l'API, qui recharge le modèle à chaque requête.

api/main.py n'est pas modifié : on importe l'application puis on remplace le
dictionnaire global MODELE par un dictionnaire dont la clé "m" relit
models/prod/model.pkl sur disque à chaque accès (= à chaque estimation).
Lancement depuis la racine :
  python -m uvicorn --app-dir tp10-securite main_lent:app --port 8100
"""
import sys
from pathlib import Path

import joblib

RACINE = Path(__file__).resolve().parent.parent
if str(RACINE) not in sys.path:
    sys.path.insert(0, str(RACINE))

import api.main as principal  # noqa: E402


class ModeleRechargeChaqueFois(dict):
    def __getitem__(self, cle):
        if cle == "m":
            return joblib.load(RACINE / "models" / "prod" / "model.pkl")
        return super().__getitem__(cle)


principal.MODELE = ModeleRechargeChaqueFois(principal.MODELE)
app = principal.app
