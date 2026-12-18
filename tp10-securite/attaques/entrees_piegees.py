"""Attaque 3 : entrées piégées (types faux, valeurs absurdes, champs en trop, injection)."""
import requests

from cibles import API, BIEN, BROUILLON, CERT_CLIENT, bref, jeton_api

PIEGES = {
    "surface texte": {**BIEN, "surface": "abc"},
    "surface negative": {**BIEN, "surface": -50},
    "surface enorme": {**BIEN, "surface": 1e9},
    "ville inconnue": {**BIEN, "ville": "Atlantide"},
    "injection SQL": {**BIEN, "ville": "Casablanca'; DROP TABLE users;--"},
    "champ en trop": {**BIEN, "role": "admin"},
    "champ manquant": {k: v for k, v in BIEN.items() if k != "surface"},
    "chambres 999": {**BIEN, "chambres": 999},
}

tok = jeton_api()
print("%-18s | %-32s | %s" % ("piège", "brouillon (HTTP)", "API réelle (HTTPS)"))
for nom, corps in PIEGES.items():
    rb = requests.post(BROUILLON + "/predict", json=corps, headers={"X-API-Key": "admin"})
    ra = requests.post(API + "/v1/estimate", json=corps,
                       headers={"Authorization": "Bearer " + tok}, verify=CERT_CLIENT)
    det_b = rb.json() if rb.headers.get("content-type", "").startswith("application/json") \
        else "page HTML de trace (%d octets)" % len(rb.text)
    det_a = ra.json()["detail"][0]["msg"] if ra.status_code == 422 else ra.json()
    print("%-18s | %s %-28s | %s %s" % (nom, rb.status_code, bref(det_b, 28), ra.status_code,
                                        bref(det_a, 60)))
