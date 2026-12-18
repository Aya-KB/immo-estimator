"""Client légitime qui passe par l'espion : un appel au brouillon (9001), un à l'API (9443)."""
import requests

from cibles import API_ESPION, BIEN, BROUILLON_ESPION, CERT_CLIENT, bref, jeton_api

r = requests.post(BROUILLON_ESPION + "/predict", json=BIEN, headers={"X-API-Key": "admin"})
print("brouillon via espion (HTTP) :", r.status_code, bref(r.text))
tok = jeton_api()
r = requests.post(API_ESPION + "/v1/estimate", json=BIEN,
                  headers={"Authorization": "Bearer " + tok}, verify=CERT_CLIENT)
print("API via espion (HTTPS)     :", r.status_code, bref(r.text))
