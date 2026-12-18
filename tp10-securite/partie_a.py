"""TP10 partie A : même entrée invalide (surface="abc") envoyée à Flask (5050) et FastAPI (8100)."""
import uuid

import requests

BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}
FLASK, API = "http://127.0.0.1:5050", "http://127.0.0.1:8100"

e, m = "parta-%s@exemple.ma" % uuid.uuid4().hex[:6], "PartA-" + uuid.uuid4().hex
requests.post(API + "/auth/register", json={"email": e, "nom": "PartA", "mot_de_passe": m})
tok = requests.post(API + "/auth/login", json={"email": e, "mot_de_passe": m}).json()["access_token"]
h = {"Authorization": "Bearer " + tok}

for nom, corps in [("bien de référence", BIEN), ('surface="abc"', {**BIEN, "surface": "abc"})]:
    rf = requests.post(FLASK + "/predict", json=corps)
    ra = requests.post(API + "/v1/estimate", json=corps, headers=h)
    print("== %s" % nom)
    print("  Flask   ->", rf.status_code, " ".join(rf.text.split())[:140])
    print("  FastAPI ->", ra.status_code, ra.text[:200])

print("== codes HTTP de l'API (question 2)")
for methode, chemin, corps in [("GET", "/v1/estimation-inconnue", None), ("GET", "/v1/estimate", None),
                               ("POST", "/v1/estimate", {**BIEN, "surface": "abc"})]:
    r = requests.request(methode, API + chemin, json=corps, headers=h)
    print("  %-4s %-26s -> %s %s" % (methode, chemin, r.status_code, r.text[:90]))
