"""TP11 - Verifie la politique CORS de l'API ImmoAI (requete preflight OPTIONS).

Usage : python verifier_cors.py [URL_API]   (defaut http://localhost:8200)
L'API doit etre lancee avec ORIGINES_AUTORISEES=http://localhost:8081 (Expo web).
"""
import sys

import requests

API = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8200"


def preflight(origine):
    r = requests.options(f"{API}/v1/estimate", timeout=5, headers={
        "Origin": origine,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization,content-type",
    })
    autorise = r.headers.get("access-control-allow-origin")
    print(f"Origin={origine:24s} status={r.status_code} "
          f"Access-Control-Allow-Origin={autorise} "
          f"Expose={r.headers.get('access-control-expose-headers')}")
    return r.status_code, autorise


if __name__ == "__main__":
    s1, a1 = preflight("http://localhost:8081")
    s2, a2 = preflight("http://localhost:9999")
    ok = s1 == 200 and a1 == "http://localhost:8081" and a2 is None and s2 >= 400
    print("RESULTAT:", "OK - 8081 autorisee, 9999 refusee" if ok else "ECHEC")
    sys.exit(0 if ok else 1)
