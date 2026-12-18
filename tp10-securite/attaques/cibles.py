"""Paramètres communs aux scripts d'attaque (TP10 partie C)."""
import json
import uuid
from pathlib import Path

import requests

ICI = Path(__file__).resolve().parent
TP10 = ICI.parent
CERT_CLIENT = str(TP10 / "certs" / "client.pem")      # autorité locale générée par trustme

BROUILLON = "http://127.0.0.1:8101"
BROUILLON_ESPION = "http://127.0.0.1:9001"
API = "https://localhost:8443"
API_ESPION = "https://localhost:9443"

BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


def jeton_api(base=API):
    """Crée (une seule fois) un compte de test sur l'API réelle et met le jeton en cache."""
    cache = TP10 / "tmp" / "jeton_attaques.json"
    if cache.exists():
        d = json.loads(cache.read_text())
        r = requests.get(base + "/auth/me", headers={"Authorization": "Bearer " + d["jeton"]},
                         verify=CERT_CLIENT)
        if r.status_code == 200:
            return d["jeton"]
    email = "testeur-%s@exemple.ma" % uuid.uuid4().hex[:6]
    mdp = "Tp10-" + uuid.uuid4().hex
    requests.post(base + "/auth/register", json={"email": email, "nom": "Testeur",
                  "mot_de_passe": mdp}, verify=CERT_CLIENT).raise_for_status()
    r = requests.post(base + "/auth/login", json={"email": email, "mot_de_passe": mdp},
                      verify=CERT_CLIENT)
    r.raise_for_status()
    cache.parent.mkdir(exist_ok=True)
    cache.write_text(json.dumps({"email": email, "jeton": r.json()["access_token"]}))
    return r.json()["access_token"]


def bref(texte, n=160):
    texte = " ".join(str(texte).split())
    return texte if len(texte) <= n else texte[:n] + "..."
