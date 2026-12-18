# TP10 — Déployer et sécuriser une API REST

## Vérification

| Exigence | État | Preuve / limite |
|---|---|---|
| API REST et validation des entrées | Réalisé | FastAPI, modèles Pydantic stricts et routes `/v1`. |
| Authentification et rôles | Réalisé | JWT, rôles utilisateur/admin, tests d'accès dans `tests/test_api.py`. |
| Protection et configuration | Réalisé en local | Secrets d'environnement, limitation de débit, CORS configuré, images non-root et health checks. La limite mémoire des requêtes est en processus et doit être déplacée vers un proxy partagé en multi-réplica. |
| Conteneurisation | Réalisée | `Dockerfile`, `compose.yaml`, manifests Kubernetes. Images API `immo-api:1.9` et frontend `immo-front:1.14` construites et déployées sur le cluster local. Pour Compose, lance d'abord `npm.cmd run build` dans `frontend/`, puis `docker compose up -d --build`. |
| HTTPS/MITM et charge | À exécuter sur l'environnement final | Le service local ne termine pas TLS. Configurer TLS sur l'Ingress/reverse proxy et effectuer les contrôles depuis un client. |
| Variante Flask de comparaison | Réalisée pour le laboratoire | `api/flask_compare.py` reproduit un endpoint de prédiction avec Bearer token, validation stricte, taille maximale, request ID et réponse sans cache. C'est un exemple local, distinct de l'API produit. |

Le démarrage Docker Desktop nécessite un fichier `.env` local avec `JWT_SECRET` d'au moins 32 caractères, `ADMIN_EMAIL` et `ADMIN_PASSWORD`. Le modèle est fourni dans `.env.example` : copie-le vers `.env`, puis remplace les valeurs d'exemple par des secrets locaux. Le `.env` déjà présent n'a pas été modifié; son unique ligne ne suit pas la syntaxe `NOM=valeur` et Compose ne peut donc pas y lire les variables requises. Ne publie jamais les secrets.

```powershell
docker compose up --build
```

L'application répond sur `http://localhost:8080`; l'API est sur le port 8000 et ne fournit pas HTTPS local.

### Comparaison Flask locale

```powershell
.\.venv\Scripts\pip.exe install -r requirements-tp10-flask.txt
$env:TP10_BEARER_TOKEN = 'une-cle-locale-de-24-caracteres-minimum'
.\.venv\Scripts\python.exe api\flask_compare.py
```

Le service écoute uniquement `127.0.0.1:8020`. Pour une requête d'inférence, envoyer un JSON `{"dataframe_split":{"columns":[...],"data":[[...]]}}` avec `Authorization: Bearer <token>`. Ce serveur pédagogique n'a pas TLS; ne le publie pas sur le réseau.
