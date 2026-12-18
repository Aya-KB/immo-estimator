# ImmoAI Maroc

Prototype pédagogique d'estimation immobilière avec FastAPI, React/Vite, scikit-learn et outillage MLOps.

> Les 2 000 exemples du dataset sont simulés. Les estimations et scores ne décrivent pas le marché réel marocain.

## Démarrage local (Windows)

Prérequis : Python 3.11, Node.js/npm, fichier `.env` local avec `JWT_SECRET` (32 caractères minimum), `ADMIN_EMAIL` et `ADMIN_PASSWORD`. `GROQ_API_KEY` est facultative. Ne publiez jamais `.env`.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-api.txt
cd frontend
npm ci
npm run dev
```

Dans un second terminal à la racine :

```powershell
.\.venv\Scripts\python.exe -m uvicorn api.main:app --reload --port 8000
```

Interface : `http://localhost:5173`. Swagger : `http://localhost:8000/docs`.

## Fonctions

L'espace utilisateur comprend aussi un diagnostic fondé uniquement sur les caractéristiques saisies, un simulateur what-if non enregistré, des calculs brut/net de rendement locatif, une recherche par budget limitée à l'historique du compte, un graphique d'historique et une carte schématique interactive des dix villes. Le rapport PDF présente le prix, la fourchette, le prix au m² et les caractéristiques dans une fiche structurée. Les statistiques de ville et le modèle restent explicitement simulés.

Inscription/connexion, estimation en DH, explication SHAP, historique/comparaison, rapport PDF téléchargeable (résultat et historique), profil (nom/e-mail/mot de passe), simulateurs, favoris/dossiers/notes, statistiques simulées, assistant immobilier animé et panneau admin. Changer l'e-mail ou le mot de passe exige le mot de passe actuel. Les rapports PDF sont privés par propriétaire. L'assistant cite ses guides et garde un mode documentaire local si Groq est absent.

L'interface inclut une navigation responsive, des transitions animées, le chargement différé des pages et le respect de `prefers-reduced-motion`. Le cluster local vérifié utilise `immo-api:1.8` (4 réplicas) et `immo-front:1.13` (2 réplicas); la version applicative de l'API est exposée par `/health`.

## MLOps et résultats

- `dvc repro` prépare, entraîne et évalue le modèle selon `dvc.yaml`.
- `\.venv\Scripts\python.exe -m pip install -r requirements-workflows.txt` installe Prefect; `\.venv\Scripts\python.exe src\flux_prefect.py` lance le flow.
- `src/comparer_cv.py` compare les 11 modèles et requiert un serveur MLflow sur `127.0.0.1:5000`.
- `src/comparer_frameworks.py` lance FLAML/H2O; H2O nécessite Java.
- Résultats, Model Card, workflow Orange et métriques sont archivés sous `reports/`.

Voir [la synthèse de présentation](reports/presentation_projet.md), [la conformité TP](reports/conformite_tps.md) et [l'état de finalisation](reports/etat_finalisation.md).

## Déploiement

Docker Compose : créez `.env` à la racine avec `JWT_SECRET` (32 caractères minimum), `ADMIN_EMAIL`, `ADMIN_PASSWORD` et, facultativement, `GROQ_API_KEY`, puis lancez :

```powershell
docker compose up --build -d
```

L'application est sur `http://localhost:8080`, Swagger sur `http://localhost:8000/docs`. Les données SQLite persistent dans le volume `immo_data`. Arrêt : `docker compose down` (le volume de données est conservé).

Les manifests Kubernetes de `k8s/` attendent un secret `immo-secrets`, un PVC `immo-data`, les images construites et un cluster accessible. L'endpoint admin contrôle l'API, la base, le modèle et le dernier rapport local Prefect. La télémétrie live des pods/runs et le calcul du Data Drift ne sont pas configurés.
