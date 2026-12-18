# TP11 — Applications web et mobile autour du modèle ImmoAI Maroc

Trois clients du même modèle de prix (`models/prod/model.pkl`, immo-prix v9) :

| Dossier | Technologie | Où est le modèle ? | Port |
|---|---|---|---|
| `web_flask/` | Flask (v1 naïve `app_v1.py`, v2 validée `app.py`) | dans le site (joblib) | 5050 |
| `web_django/` | Django 5.2 (`immo_site` + appli `estimations`) | appelle l'API FastAPI | 8280 |
| `app_mobile/` | React Native + Expo (web, Android, iOS) | appelle l'API FastAPI | 8081 (Expo web) |
| — | API FastAPI existante (`api/main.py`) | — | 8200 |
| `app_mobile/muet.py` | serveur qui accepte sans répondre (test de délai) | — | 8998 |

Résultats et plan de tests : [bilan-tp11.md](bilan-tp11.md).

## 0. Prérequis

- Python : `.venv` du dépôt (`pip install django` en plus de `requirements-api.txt` et Flask).
- Node ≥ 18 (testé avec Node 26 / npm 11).
- Secrets locaux : `cp .env.example .env` puis remplir (le `.env` n'est jamais commité).

## 1. API FastAPI (port 8200)

Depuis Git Bash :

```bash
./tp11-applications/lancer_api.sh          # génère tmp/api.env (JWT_SECRET...) au 1er lancement
python tp11-applications/verifier_cors.py  # preflight : 8081 autorisée, 9999 refusée
```

Le script fixe `DB_PATH=tp11-applications/tmp/app.db` (jamais `data/app.db`),
`ORIGINES_AUTORISEES=http://localhost:8081` et `OMP_NUM_THREADS=1` (sous forte charge
CPU, une prédiction passe de 5-14 s à ~0,1-0,2 s).

Équivalent PowerShell :

```powershell
$env:JWT_SECRET = "<au moins 32 caractères>"; $env:ADMIN_EMAIL = "admin.tp11@example.com"
$env:ADMIN_PASSWORD = "<mot de passe>"; $env:DB_PATH = "tp11-applications/tmp/app.db"
$env:ORIGINES_AUTORISEES = "http://localhost:8081"; $env:OMP_NUM_THREADS = "1"
.venv\Scripts\python.exe -m uvicorn api.main:app --host 0.0.0.0 --port 8200
```

Comptes à créer une fois (POST `/auth/register`) : le compte de service Django
(identifiants du `.env`) et le compte de démonstration mobile (`app_mobile/src/config.js`).

```bash
curl -X POST localhost:8200/auth/register -H 'Content-Type: application/json' \
  -d '{"email":"demo.mobile@example.com","nom":"Demo Mobile","mot_de_passe":"DemoMobile-2026"}'
```

## 2. Flask (port 5050)

```bash
cd tp11-applications/web_flask
python app_v1.py            # v1 : seule vérification « est-ce un nombre »
python app.py               # v2 : mêmes bornes que l'API (+ POST /api/estimate en JSON)
python tester_flask.py v2   # POST réels : témoin, surface -5, "abc"
```

`FLASK_PORT=5051` permet de changer de port si 5050 est occupé.

## 3. Django (port 8280)

```bash
cd tp11-applications/web_django
python manage.py migrate
python manage.py test estimations -v 2   # API 8200 lancée : témoin, -5 sans appel API, API arrêtée
python manage.py runserver 8280
python essai_runserver.py                # GET + jeton CSRF + POST témoin sur le vrai serveur
python manage.py createsuperuser         # puis http://localhost:8280/admin/
```

## 4. Mobile Expo (port 8081)

```bash
cd tp11-applications/app_mobile
npm install
python muet.py &                # serveur muet sur 8998
node essai.mjs                  # couche service sans écran, 5 situations
node essai_429.mjs              # dépassement de la limite de débit (429)
npx expo start --web --port 8081   # écran dans le navigateur
npx expo export --platform web     # build web statique dans dist/
npx expo start                     # QR code pour Expo Go sur téléphone (changer API_URL)
```

## 5. Conteneur

```bash
docker build -t immo-api:tp11 .     # depuis la racine du dépôt
docker run -d --name immo-api-tp11 -p 8200:8000 \
  -e JWT_SECRET=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... \
  -e ORIGINES_AUTORISEES=http://localhost:8081 -e OMP_NUM_THREADS=1 immo-api:tp11
docker logs immo-api-tp11 | grep request_id
docker rm -f immo-api-tp11
```

La base du conteneur est neuve : recréer les deux comptes avant `essai.mjs` et Django.
