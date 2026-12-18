# Bilan TP10 : construire, déployer et sécuriser l'API REST (ImmoAI Maroc)

Exécuté le 18/12/2026 sous Windows 11, Python 3.11 (`.venv`), Docker Desktop, avec l'API réelle `api/main.py` (modèle `immo-prix v9 (boosting_monotone)`, un `HistGradientBoostingRegressor`).

Toutes les sorties citées viennent des fichiers de `resultats/`, produits par `rejouer_tp10.ps1`. On adapte le TP au projet ainsi :
- `montant` devient `surface` ;
- la « clé d'API » de la version sécurisée est le couple JWT + `/auth/login` ;
- `fraude-api` devient `immo-api`.

## 1. Partie A : Flask ou FastAPI sur une entrée invalide (`resultats/partie_a.txt`)

```
== surface="abc"
  Flask   -> 500 <!doctype html> <html lang=en> <title>500 Internal Server Error</title> ...
  FastAPI -> 422 {"detail":[{"type":"float_parsing","loc":["body","surface"],"msg":"Input should be a valid number, unable to parse string as a number","input":"abc"}]}
== codes HTTP de l'API (question 2)
  GET  /v1/estimation-inconnue    -> 404 {"detail":"Not Found"}
  GET  /v1/estimate               -> 405 {"detail":"Method Not Allowed"}
  POST /v1/estimate               -> 422 {"detail":[{"type":"float_parsing",...
```

Les deux services donnent le même prix pour le bien de référence. Flask renvoie 1 305 344 DH et FastAPI l'arrondit à 1 305 000 DH. Côté Flask, le journal serveur contient `ValueError: could not convert string to float: 'abc'`.

## 2. Partie B : mesures de charge (20 clients simultanés, `POST /v1/estimate`)

Le script `charge.py` crée un compte, se connecte, envoie une requête d'échauffement, puis lance 20 threads de 10 requêtes chacun (200 requêtes). Chaque requête a un délai maximal de 60 s.

Pendant ces mesures, `LIMITE_PAR_MINUTE=1000000` et `LIMITE_LOGIN_PAR_MINUTE=1000`. Avec la valeur de production (30 par minute et par utilisateur), environ 85 % des 200 requêtes recevraient un 429 : on mesurerait le limiteur, pas le serveur.

`OMP_NUM_THREADS=1` limite chaque prédiction à un seul thread OpenMP.

| Mesure | Modèle | Workers | OMP | req/s | Médiane (ms) | p95 (ms) | Statuts |
|---|---|---|---|---|---|---|---|
| `lent_w1` | rechargé à chaque requête | 1 | défaut | **0,9** | 14 971 | 33 330 | 200 × 200 |
| `rapide_w1` | chargé une fois | 1 | défaut | **7,2** | 2 220 | 5 037 | 200 × 200 |
| `rapide_w2` | chargé une fois | 2 | défaut | **3,1** | 5 287 | 12 543 | 200 × 200 |
| `lent_w1_omp1` | rechargé à chaque requête | 1 | 1 | **2,5** | 7 629 | 10 612 | 200 × 200 |
| `rapide_w1_omp1` | chargé une fois | 1 | 1 | **14,4** | 1 316 | 1 801 | 200 × 200 |
| `rapide_w2_omp1` | chargé une fois | 2 | 1 | **20,3** | 659 | 1 941 | 200 × 200 |

Lecture :
- **Charger une fois ou recharger à chaque requête.** À configuration égale (OMP=1), le chargement unique est 5,8 fois plus rapide en débit : 14,4 contre 2,5 req/s. La médiane passe de 7 629 à 1 316 ms. Dans `main_lent.py`, chaque estimation relit `models/prod/model.pkl` (876 Ko) sur le disque.
- **1 ou 2 workers.** À OMP=1, `--workers 2` monte de 14,4 à 20,3 req/s (+41 %) et la médiane est divisée par 2. Ce n'est pas ×2, car la machine est partagée.
- **Valeur ajoutée.** Avec le réglage OpenMP par défaut, le `HistGradientBoosting` lance plusieurs threads par prédiction. Avec 20 requêtes simultanées, ces threads se disputent les cœurs : on passe de 14,4 à 7,2 req/s avec 1 worker. Avec 2 workers, c'est encore pire (3,1 req/s), car deux processus se disputent les mêmes cœurs. **Recommandation : déployer avec `OMP_NUM_THREADS=1`, puis monter en charge par workers ou réplicas.**
- **Limites des mesures.** L'hôte était chargé : CPU à 100 % pendant la campagne, dû surtout au processus `com.docker.sailor` de Docker Desktop. Les valeurs varient d'une série à l'autre : une première série `rapide_w1` (25 requêtes par client) avait donné 1,8 req/s. Seules les comparaisons d'une même série sont fiables.
- **Incident observé.** Lors d'un premier essai `--workers 2` sous Windows, sans délai maximal côté client, le journal s'est arrêté à 21:50:29 avec 276 réponses. 9 connexions sont restées `ESTABLISHED` sans réponse pendant 8 minutes, alors que `/health` répondait encore. Cet essai a été arrêté et n'apparaît pas dans le tableau. Depuis, `charge.py` compte les délais dépassés (`timeout`). Les deux nouvelles séries à 2 workers n'ont eu aucun délai dépassé.

## 3. Partie C : 8 pratiques, même attaque sur le brouillon et sur l'API réelle

Le brouillon (`brouillon.py`) tourne en HTTP sur le port 8101. L'API réelle tourne en HTTPS sur le port 8443, avec uvicorn `--ssl-*` et un certificat `trustme` local. Les clients vérifient le certificat avec `verify=certs/client.pem`.

| # | Pratique | Attaque (script) | Brouillon | Version sécurisée (API réelle / immo-api:1.9) |
|---|---|---|---|---|
| 1 | HTTPS | `espion.py` relais 9001→8101 et 9443→8443, `ecouter.py` | L'espion lit tout en clair : `X-API-Key: admin..Content-Type: application/json....{"ville": "Casablanca", "type_bien": "appartement", "surface": 95, ...` puis `{.  "prix": 1305344.}` | L'espion ne voit que du chiffré : `[9443 client->serveur] 517 octets : ............\|.........gk&..4.-...'G...` (seul le nom `localhost`, envoyé en SNI, reste lisible). Le client obtient quand même `200`. |
| 2 | Clé / authentification | `deviner_cle.py` (dictionnaire de 15 mots) | `CLE TROUVEE : admin en 12 essais -> {'prix': 1305344}`, sans aucune limite | `/auth/login` : `401 identifiants invalides` 10 fois, puis `429 trop de requetes` → `bilan : {401: 10, 429: 5}` |
| 3 | Secrets hors de l'image | `docker history --no-trunc`, `printenv` | `immo-api:mauvais` : `ENV CLE_API=admin JWT_SECRET=secret-jwt-ecrit-en-dur-dans-l-image-0123456789 ADMIN_EMAIL=admin@immo.ma ADMIN_PASSWORD=MotDePasseAdmin2026!` est visible dans l'historique et dans `printenv` | `immo-api:1.9` : aucune ligne ENV secrète dans l'historique, `printenv` filtré vide. Les secrets sont fournis au lancement par `--env-file` (fichier temporaire hors Git, supprimé après). |
| 4 | Validation | `entrees_piegees.py` (8 pièges) | `surface negative -> 200 {'prix': 352880}`, `surface enorme -> 200 {'prix': 5458199}`, `ville inconnue -> 200`, `injection SQL -> 200`, `champ en trop -> 200`, `chambres 999 -> 200`, `surface texte -> 500`, `champ manquant -> 500` | 8 pièges sur 8 → `422` : `Input should be greater than or equal to 10`, `Extra inputs are not permitted`, `Field required`, etc. |
| 5 | Limite de débit | `inonder.py` (100 requêtes) | `{200: 100}` | `{200: 29, 429: 71} \| premier 429 à la requête 30` (30 par minute et par utilisateur ; une estimation valide envoyée juste avant par `ecouter.py` est comptée) |
| 6 | Erreurs discrètes | `provoquer_erreur.py` (`{"ville":"Casablanca","surface":"abc"}`) | `500 text/html 22500 octets`, `débogueur Werkzeug : True`. On y lit les chemins `C:\immo\immo-estimator\tp10-securite\brouillon.py` et `src\commun.py`, le code source `if cle != CLE_API:` et `log.info("appel cle=%s ...")`, et le `SECRET` du débogueur. | `422 application/json`, `X-Request-ID = 930e9b5a-…`, liste de champs invalides, sans trace ni chemin |
| 7 | Conteneur sans privilèges | `docker exec … whoami` et `touch models/prod/pirate.pkl` | `root` ; `ECRITURE_REUSSIE: -rw-r--r-- 1 root root 0 … models/prod/pirate.pkl` | `app` ; `touch: cannot touch 'models/prod/pirate.pkl': Permission denied` |
| 8 | Journal | lecture de `tmp/brouillon.log` et `tmp/api_https.log` | `INFO appel cle=admin donnees={'ville': 'Casablanca', ..., 'surface': 'abc', ...}` : la clé et les données sont en clair | `INFO request_id=71b44c3f-… POST /v1/estimate status=429 duration_ms=6.6` : seulement l'identifiant, la méthode, le chemin, le statut et la durée. Une recherche de `mot_de_passe`, `Bearer`, `eyJ`, `@exemple` ou `admin@` dans le journal donne **0** occurrence. |

Extraits complets dans `resultats/journaux.txt` :

```
== brouillon (tmp/brouillon.log) ==
2026-12-18 22:17:18,702 INFO appel cle=admin donnees={'ville': 'Casablanca', 'type_bien': 'appartement', 'surface': 95, ...}
2026-12-18 22:17:30,810 INFO appel cle=admin donnees={'ville': 'Casablanca', 'type_bien': 'appartement', 'surface': 'abc', ...}
== API réelle (tmp/api_https.log) ==
2026-12-18 22:17:26,284 INFO request_id=888bd062-9a92-4c3d-a13d-3f2c61e6ad43 POST /v1/estimate status=200 duration_ms=132.1
2026-12-18 22:17:33,204 INFO request_id=fad3f140-e3f3-4cac-92a2-46bf4f5c7b99 POST /v1/estimate status=422 duration_ms=218.4
2026-12-18 22:18:15,908 INFO request_id=71b44c3f-ef74-4fbc-beb0-4f35f08fe0ce POST /v1/estimate status=429 duration_ms=6.6
2026-12-18 22:18:24,221 INFO request_id=8e79a5e3-a9ba-4212-9ca9-d365c275f3d4 POST /auth/login status=401 duration_ms=301.2
2026-12-18 22:18:46,887 INFO request_id=676e9352-a1f7-48ce-a66f-ec451c98748a POST /auth/login status=429 duration_ms=2.4
```

Pour l'étape D, l'image `immo-api:mauvais` est construite `FROM immo-api:1.9` avec `USER root` et les secrets en `ENV`. Ensuite, les conteneurs `tp10-mauvais` (port 8181) et `tp10-sur` (port 8182) sont supprimés par `docker rm -f`, puis l'image par `docker rmi immo-api:mauvais`. Aucune autre image n'est supprimée.

## 4. Réponses aux questions

1. **500 ou 422 pour `surface="abc"`.** Le 422 de FastAPI aide le développeur du client : il indique le champ (`["body","surface"]`), la règle violée et la valeur reçue. Le 500 de Flask ne dit qu'« Internal Server Error » au client. La vraie cause (`ValueError`) reste dans le journal du serveur, que le client ne voit pas, et ressemble à une panne du serveur alors que c'est une faute du client.
2. **404, 405 et 422.** 404 : la ressource n'existe pas (`/v1/estimation-inconnue`). 405 : la route existe, mais pas pour cette méthode (`GET /v1/estimate`, seul `POST` est déclaré). 422 : bonne route et bonne méthode, mais le corps ne respecte pas le schéma Pydantic `Bien`.
3. **Médianes chargé une fois ou rechargé (OMP=1).** 1 316 ms contre 7 629 ms, soit un rapport d'environ 5,8, comme le débit (14,4 contre 2,5 req/s). Sans OMP : 2 220 contre 14 971 ms, soit environ 6,7. Les tests fonctionnels passeraient aussi avec `main_lent.py`, car la réponse est identique : seul le temps change. Ce point est déduit du code et n'a pas été exécuté : `tests/test_api.py` importe `api.main`, pas `main_lent`. Un test de performance l'aurait détecté : un test de charge, ou un test avec budget de latence (par exemple, p95 inférieur à X ms sous N clients).
4. **Débits 1 et 2 workers.** 14,4 contre 20,3 req/s avec OMP=1, et 7,2 contre 3,1 avec OMP par défaut (sur-souscription). Avec `--workers 2`, la limite n'est plus exacte : le limiteur de `api/main.py` est un `defaultdict(deque)` **en mémoire, propre à chaque processus**. Chaque worker compte de son côté, donc un utilisateur peut obtenir jusqu'à 2 × 30 estimations par minute, selon la répartition des connexions. Pour une limite exacte, il faut un compteur partagé (Redis) ou une limite appliquée par le reverse proxy ou l'Ingress.
5. **Clé longue en HTTP.** Non. L'espion lit `X-API-Key: admin` en clair : il lirait de la même façon une clé de 43 caractères aléatoires, ou un jeton JWT, et pourrait la rejouer. La longueur protège contre la devinette, pas contre l'écoute. Il faut toujours combiner HTTPS (confidentialité du transport) et une clé ou un jeton fort (authentification).
6. **Protection contre les essais en masse.** Dans ce projet, `/auth/login` appelle `limiter(ip, 10)` **avant** de vérifier le mot de passe : les 401 sont comptés et le 11ᵉ essai reçoit un 429 (mesuré : `{401: 10, 429: 5}`). On peut ajouter :
   - un verrouillage progressif par compte (délai exponentiel) ;
   - une limite par identifiant en plus de l'IP, partagée entre workers (Redis) ;
   - une alerte sur le taux de 401 dans les journaux ;
   - des jetons ou clés longs et aléatoires, révocables.
7. **`.env` dans `.gitignore` et `.dockerignore`.** `.gitignore` empêche de le pousser dans le dépôt, où il resterait dans l'historique. `.dockerignore` empêche un `COPY . .` de le copier dans une couche de l'image, lisible par quiconque obtient l'image (voir la pratique 3). En production, les secrets vont dans le gestionnaire de secrets de la plateforme (Secret Kubernetes ou coffre type Vault) et sont injectés au lancement comme variables d'environnement. C'est ce que fait `immo-api:1.9` avec `--env-file`.
8. **Réponse plausible sur une entrée absurde.** Le brouillon répond `surface: -50 -> 200 {'prix': 352880}` et `chambres: 999 -> 200`. C'est plus dangereux qu'un 500 : une valeur plausible mais fausse est **acceptée et utilisée** sans alerte (affichée à un client, enregistrée, utilisée pour une décision d'achat). Un 500 se voit, se journalise et se corrige. Une mauvaise estimation silencieuse, non.
9. **Code ou déploiement.**
   - *Assurées par le code de l'API* : 2 (authentification JWT et limite sur `/auth/login`), 4 (validation Pydantic `extra=forbid` et bornes), 5 (limiteur, à déplacer vers un composant partagé en multi-réplica), 6 (erreurs JSON sans trace, `X-Request-ID`), 8 (journal sans données sensibles).
   - *Assurées par le déploiement* : 1 (TLS, terminé ici par uvicorn et en production par l'Ingress ou le reverse proxy), 3 (secrets injectés par l'environnement, `.dockerignore`, Secret Kubernetes), 7 (`USER app` dans le Dockerfile et montage du modèle en lecture seule).
   - La 3 dépend aussi du code : `api/main.py` lit `JWT_SECRET` dans l'environnement et refuse de démarrer s'il fait moins de 32 caractères.

## 5. Ce qui reste hors de ce TP local

- Le certificat est local (`trustme`) : en production, il faut un certificat signé, géré sur l'Ingress.
- La limite de débit reste en mémoire et propre à chaque processus (question 4).
- Les mesures de charge dépendent de l'hôte, qui était saturé (voir la section 2).
