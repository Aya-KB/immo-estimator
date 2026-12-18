"""Essai de bout en bout sur un VRAI serveur Django (python manage.py runserver 8280).

Recupere le jeton CSRF (cookie + champ cache), poste le bien temoin et affiche
le prix et la reference request_id enregistres dans l'historique.
"""
import re
import sys

import requests

URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8280/"
s = requests.Session()
page = s.get(URL, timeout=30)
csrf = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', page.text).group(1)
r = s.post(URL, timeout=30, headers={"Referer": URL}, data={
    "csrfmiddlewaretoken": csrf, "ville": "Casablanca", "type_bien": "appartement",
    "surface": "95", "chambres": "3", "score_quartier": "7", "age": "10", "etage": "3",
    "parking": "on"})
prix = re.search(r"Prix estime : (\d+) DH", r.text)
rid = re.search(r'id="request-id">([0-9a-f-]+)<', r.text)
err = re.search(r'id="erreur">(.*?)<', r.text)
print(f"[runserver] HTTP {r.status_code} prix={prix.group(1) if prix else None} "
      f"request_id={rid.group(1) if rid else None} erreur={err.group(1) if err else None}")
