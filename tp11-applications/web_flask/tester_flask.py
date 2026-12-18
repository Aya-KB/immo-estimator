"""Teste REELLEMENT v1 et v2 en POST sur un vrai serveur Flask (port 5050).

Usage : lancer `python app_v1.py` (ou app.py) puis `python tester_flask.py v1` (ou v2).
"""
import re
import sys

import requests

import os
URL = f"http://localhost:{os.getenv('FLASK_PORT', '5050')}/"
TEMOIN = {"ville": "Casablanca", "type_bien": "appartement", "surface": "95", "chambres": "3",
          "score_quartier": "7", "age": "10", "etage": "3", "jardin": "0", "parking": "1",
          "piscine": "0"}


def essai(nom, **modif):
    r = requests.post(URL, data={**TEMOIN, **modif}, timeout=60)
    prix = re.search(r"Prix estime : ([\d ]+) DH", r.text)
    err = re.findall(r"<li>(.*?)</li>", r.text)
    print(f"[{sys.argv[1] if len(sys.argv) > 1 else '?'}] {nom:12s} HTTP {r.status_code} -> "
          + (f"prix {prix.group(1)} DH" if prix else f"refuse : {err}"))


essai("temoin")
essai("surface=-5", surface="-5")
essai("surface=abc", surface="abc")
