# TP10 : construire, déployer et sécuriser l'API REST (ImmoAI Maroc)

Ce dossier contient les preuves exécutées du TP10. `api/main.py` n'est pas modifié : on lance l'API réelle telle quelle et on la compare à des contre-exemples.

| Fichier | Rôle |
|---|---|
| `flask_app.py` | Partie A : même modèle servi par Flask, sans validation (port 5050) |
| `partie_a.py` | Envoie `surface="abc"` à Flask (500) et à FastAPI (422) |
| `main_lent.py` | Partie B : API qui recharge `model.pkl` à chaque requête (wrapper, sans modifier l'API) |
| `charge.py` | Partie B : 20 clients simultanés, mesure du débit (req/s), de la médiane et du p95 |
| `brouillon.py` | Partie C : API volontairement vulnérable (port 8101, HTTP) |
| `attaques/` | `espion.py`, `ecouter.py`, `deviner_cle.py`, `entrees_piegees.py`, `inonder.py`, `provoquer_erreur.py` |
| `Dockerfile.mauvais` | Image contre-exemple : secrets dans `ENV` et processus root |
| `rejouer_tp10.ps1` | Rejoue tout et écrit les sorties dans `resultats/` |
| `bilan-tp10.md` | Mesures, tableau de sécurité et réponses aux questions |

```powershell
.\.venv\Scripts\python.exe -m pip install trustme      # une fois
powershell -ExecutionPolicy Bypass -File tp10-securite\rejouer_tp10.ps1            # tout
powershell -ExecutionPolicy Bypass -File tp10-securite\rejouer_tp10.ps1 -Etapes C  # une partie
```

Le script génère des secrets éphémères et utilise une base temporaire (`tmp/app.db`). Il crée le certificat local avec `python -m trustme -d tp10-securite/certs` s'il manque. `certs/`, `tmp/` et `*.env` ne sont pas versionnés. Il arrête tous les serveurs qu'il a lancés. À l'étape D, il supprime aussi les conteneurs et l'image `immo-api:mauvais`.
