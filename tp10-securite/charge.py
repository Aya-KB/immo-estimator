"""TP10 partie B : test de charge de POST /v1/estimate.

N clients simultanés (threads, une session HTTP chacun) envoient chacun R requêtes
avec le bien de référence. Affiche débit (req/s), médiane et p95 des latences.
Usage : python tp10-securite/charge.py --url http://127.0.0.1:8100 --clients 20 --requetes 25 --nom essai
"""
import argparse
import json
import statistics
import threading
import time
import uuid
from pathlib import Path

import requests

BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


def jeton(url, verify):
    email = "charge-%s@exemple.ma" % uuid.uuid4().hex[:8]
    mdp = "Charge-" + uuid.uuid4().hex
    r = requests.post(url + "/auth/register",
                      json={"email": email, "nom": "Charge", "mot_de_passe": mdp}, verify=verify)
    r.raise_for_status()
    r = requests.post(url + "/auth/login", json={"email": email, "mot_de_passe": mdp},
                      verify=verify)
    r.raise_for_status()
    return r.json()["access_token"]


def p(valeurs, q):
    v = sorted(valeurs)
    return v[min(len(v) - 1, int(round(q * (len(v) - 1))))]


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--url", default="http://127.0.0.1:8100")
    a.add_argument("--clients", type=int, default=20)
    a.add_argument("--requetes", type=int, default=25, help="requêtes par client")
    a.add_argument("--nom", default="mesure")
    a.add_argument("--verify", default=True)
    a.add_argument("--timeout", type=float, default=60, help="délai max par requête (s)")
    args = a.parse_args()

    tok = jeton(args.url, args.verify)
    entetes = {"Authorization": "Bearer " + tok}
    latences, statuts, verrou = [], {}, threading.Lock()

    # échauffement (hors mesure)
    requests.post(args.url + "/v1/estimate", json=BIEN, headers=entetes, verify=args.verify)

    def client():
        s = requests.Session()
        for _ in range(args.requetes):
            t0 = time.perf_counter()
            try:
                code = s.post(args.url + "/v1/estimate", json=BIEN, headers=entetes,
                              verify=args.verify, timeout=args.timeout).status_code
            except requests.RequestException:
                code = "timeout"                      # pas de réponse dans le délai
                s = requests.Session()
            dt = (time.perf_counter() - t0) * 1000
            with verrou:
                latences.append(dt)
                statuts[code] = statuts.get(code, 0) + 1

    fils = [threading.Thread(target=client) for _ in range(args.clients)]
    debut = time.perf_counter()
    for f in fils:
        f.start()
    for f in fils:
        f.join()
    duree = time.perf_counter() - debut

    res = {"nom": args.nom, "url": args.url, "clients": args.clients,
           "requetes": len(latences), "duree_s": round(duree, 2),
           "req_par_s": round(len(latences) / duree, 1),
           "mediane_ms": round(statistics.median(latences), 1),
           "p95_ms": round(p(latences, 0.95), 1),
           "statuts": {str(k): v for k, v in sorted(statuts.items(), key=str)}}
    print(json.dumps(res, ensure_ascii=False))
    sortie = Path(__file__).resolve().parent / "resultats" / ("charge_%s.json" % args.nom)
    sortie.parent.mkdir(exist_ok=True)
    sortie.write_text(json.dumps(res, ensure_ascii=False, indent=2), encoding="utf-8")


if __name__ == "__main__":
    main()
