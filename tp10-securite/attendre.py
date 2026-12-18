"""Attend qu'une URL /health réponde 200 (utilisé par rejouer_tp10.ps1)."""
import sys
import time

import requests

url = sys.argv[1]
verify = sys.argv[2] if len(sys.argv) > 2 else True
for _ in range(120):
    try:
        if requests.get(url, timeout=2, verify=verify).status_code == 200:
            print("pret :", url)
            sys.exit(0)
    except requests.RequestException:
        pass
    time.sleep(1)
print("ECHEC : pas de reponse de", url)
sys.exit(1)
