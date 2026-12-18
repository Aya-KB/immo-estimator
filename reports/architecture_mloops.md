# Architecture globale ImmoAI Maroc

```mermaid
flowchart LR
  U[Utilisateur] -->|HTTPS / navigateur| WEB[React + Vite]
  WEB -->|/api| NGINX[Nginx non-root]
  NGINX -->|Service immo-api| API[FastAPI]
  API --> AUTH[JWT / rôles]
  API --> DB[(SQLite : comptes et historique privé)]
  API --> PROD[Modèle de production exporté]
  DATA[(CSV immobilier simulé)] --> DVC[DVC : versions des données]
  DATA --> PREP[Nettoyage et préparation]
  PREP --> CV[Comparaison CV des modèles TP]
  CV --> ORANGE[Orange3 : Gradient Boosting TP5]
  CV --> MLFLOW[MLflow : runs et registre]
  MLFLOW -->|alias production| PROD
  PROD --> API
  GIT[Git : code et manifestes] --> K8S[Kubernetes]
  WEB --> K8S
  API --> K8S
```

## Déploiement local

Les images API et frontend sont construites séparément. Le frontend appelle FastAPI via `/api`; Nginx relaie ce chemin au service `immo-api`, sans URL ni secret de cluster intégrés au JavaScript.

Les modèles et scores proviennent d'un jeu **simulé** de 2 000 biens. Ils ne décrivent pas les prix réels du marché marocain.
