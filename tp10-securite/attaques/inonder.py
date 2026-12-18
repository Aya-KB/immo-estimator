"""Attaque 4 : inondation, 100 requêtes rapides sur chaque cible."""
import requests

from cibles import API, BIEN, BROUILLON, CERT_CLIENT, jeton_api

N = 100
s = requests.Session()
codes = [s.post(BROUILLON + "/predict", json=BIEN, headers={"X-API-Key": "admin"}).status_code
         for _ in range(N)]
print("brouillon :", {c: codes.count(c) for c in sorted(set(codes))})

tok = jeton_api()
s = requests.Session()
codes = [s.post(API + "/v1/estimate", json=BIEN, headers={"Authorization": "Bearer " + tok},
                verify=CERT_CLIENT).status_code for _ in range(N)]
premier = codes.index(429) + 1 if 429 in codes else None
print("API réelle :", {c: codes.count(c) for c in sorted(set(codes))},
      "| premier 429 à la requête", premier)
