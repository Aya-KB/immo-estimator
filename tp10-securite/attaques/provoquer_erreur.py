"""Attaque 5 : provoquer une erreur et regarder ce que le serveur révèle.

Corps JSON valide mais incomplet et mal typé : le brouillon plante (debug=True),
l'API réelle refuse proprement (422) avec un identifiant de requête.
"""
import html
import re

import requests

from cibles import API, BROUILLON, CERT_CLIENT, jeton_api

CORPS = {"ville": "Casablanca", "surface": "abc"}

r = requests.post(BROUILLON + "/predict", json=CORPS, headers={"X-API-Key": "admin"})
page = html.unescape(r.text)
print("brouillon :", r.status_code, r.headers.get("content-type"), len(r.text), "octets")
titre = re.search(r"<title>(.*?)</title>", page, re.S)
print("  titre de la page    :", titre.group(1)[:110] if titre else None)
print("  débogueur Werkzeug  :", "Werkzeug Debugger" in page)
print("  chemins du serveur  :", sorted(set(re.findall(r"[A-Za-z]:\\[^\"<]*?\.py", page)))[:5])
print("  code source exposé  :", [re.sub(r"<[^>]+>", "", l).strip()
                                  for l in re.findall(r'<pre class="line[^"]*">(.*?)</pre>', page)
                                  if "CLE_API" in l or "log.info" in l][:2])
print("  secret du débogueur :", bool(re.search(r'SECRET = "[^"]+"', page)))

tok = jeton_api()
r = requests.post(API + "/v1/estimate", json=CORPS,
                  headers={"Authorization": "Bearer " + tok}, verify=CERT_CLIENT)
print("API réelle :", r.status_code, r.headers.get("content-type"), "X-Request-ID =",
      r.headers.get("x-request-id"))
print("  corps :", r.text[:400])
