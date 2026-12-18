# Bilan TP11 — Applications web et mobile pour le modèle (Flask, Django, React Native)

Exécution réelle du 18/12/2026 (Windows 11, Python 3.11.9, Django 5.2.20, Flask 3.1.3,
Node 26.13.0, npm 11.20.0, Expo SDK 58 / CLI 58.1.26, React Native 0.88.2, Docker 29.9.3).
Toutes les sorties ci-dessous sont copiées des fichiers de preuve de `tmp/` (non commités).

## Dossier témoin (fil rouge)

```json
{"ville":"Casablanca","type_bien":"appartement","surface":95,"chambres":3,"score_quartier":7,
 "age":10,"etage":3,"jardin":0,"parking":1,"piscine":0}
```

Réponse réelle de `POST /v1/estimate` (API locale, port 8200) :

```
HTTP/1.1 200 OK
x-request-id: 1666291a-08e3-41ef-a13b-a6ce8a10c87c
{"id":1,"prix":1305000,"bas":1071000,"haut":1540000,"devise":"DH","marge":0.1799,"version_modele":"immo-prix v9 (boosting_monotone)"}
```

Hors API (`joblib` + `src.commun.construire`) : `exp(predict) = 1 305 343,51` -> arrondi 1 305 000 DH.
Les **quatre clients** (API, Flask, Django, mobile) et le **conteneur** donnent 1 305 000 DH.

## Architecture

```
            +-------------------- modele dans le site --------------------+
navigateur -> Flask :5050 (app_v1.py / app.py) -> joblib models/prod/model.pkl
navigateur -> Django :8280 --JWT compte de service, timeout 5 s--> API FastAPI :8200 -> model.pkl
mobile/web -> Expo :8081 --src/service.js (JWT, AbortController 8 s)--> API FastAPI :8200
                                    (CORS : seule l'origine http://localhost:8081 est autorisee)
```

## 1. CORS — `verifier_cors.py`

```
Origin=http://localhost:8081    status=200 Access-Control-Allow-Origin=http://localhost:8081 Expose=None
Origin=http://localhost:9999    status=400 Access-Control-Allow-Origin=None Expose=None
RESULTAT: OK - 8081 autorisee, 9999 refusee
```

(`Access-Control-Expose-Headers: X-Request-ID` est envoyé sur les vraies réponses, pas sur le
preflight ; c'est ce qui permet à l'appli web de lire la référence.)

## 2. Flask — modèle dans le site (`web_flask/`)

`tester_flask.py` envoie de vrais POST de formulaire à un serveur Flask lancé
(port 5051 ce jour-là : le 5050 était occupé par l'application Flask du TP10 lancée
par un autre processus ; le port est réglable par `FLASK_PORT`, défaut 5050).

```
[v1] temoin       HTTP 200 -> prix 1 305 000 DH
[v1] surface=-5   HTTP 200 -> prix 353 000 DH          <- prix absurde pour une surface negative
[v1] surface=abc  HTTP 200 -> refuse : ['surface : ce n'est pas un nombre']
[v2] temoin       HTTP 200 -> prix 1 305 000 DH
[v2] surface=-5   HTTP 200 -> refuse : ['surface : doit etre entre 10 et 2000']
[v2] surface=abc  HTTP 200 -> refuse : ['surface : nombre attendu']
POST /api/estimate (v2, JSON, surface -5) -> {"erreurs":["surface : doit etre entre 10 et 2000"]} HTTP 422
```

Leçon : « est-ce un nombre ? » ne suffit pas ; le modèle extrapole sans prévenir. La v2
reprend exactement les bornes du schéma Pydantic `Bien` de l'API.

## 3. Django — client de l'API (`web_django/`)

- `estimations/models.py` : `Verification` (champs du bien + prix, bas, haut, version_modele, request_id, date).
- `forms.py` : mêmes bornes que l'API -> un bien invalide n'atteint jamais l'API.
- `service.py` : login du compte de service (identifiants lus dans `tp11-applications/.env`,
  modèle `.env.example`), `POST /v1/estimate` avec `timeout=5` et `raise_for_status()`.
- `views.py` enregistre l'historique ; `admin.py` (lecture seule, recherche par request_id) ; gabarit `estimer.html`.

```
$ python manage.py makemigrations estimations
  estimations\migrations\0001_initial.py  + Create model Verification
$ python manage.py migrate      ... Applying estimations.0001_initial... OK
$ python manage.py check
System check identified no issues (0 silenced).
```

Tests (`python manage.py test estimations -v 2`, client de test Django, vraie API sur 8200) :

```
[django] temoin -> prix=1305000 bas=1071000 haut=1540000 modele='immo-prix v9 (boosting_monotone)' request_id=378581e8-5fac-4d0f-928a-8b9bf64bb5b4
[django] surface=-5 -> erreurs formulaire=['Assurez-vous que cette valeur est supérieure ou égale à 10.'] appels API=0
[django] API arretee -> HTTP 200 message='Service d'estimation indisponible, reessayez plus tard.'
Ran 3 tests in 10.767s
OK
```

Journal de l'API pour la même référence :

```
2026-12-18 21:46:45,634 INFO request_id=378581e8-5fac-4d0f-928a-8b9bf64bb5b4 POST /v1/estimate status=200 duration_ms=178.2
```

Vrai serveur (`runserver 8280` + `essai_runserver.py`, jeton CSRF récupéré dans la page) :

```
[runserver] HTTP 200 prix=1305000 request_id=a78413b6-aed2-4fbb-8ecb-0ed9ca3222cb erreur=None
2026-12-18 21:47:28,795 INFO request_id=a78413b6-aed2-4fbb-8ecb-0ed9ca3222cb POST /v1/estimate status=200 duration_ms=143.1
db.sqlite3 : [(1, 'Casablanca', 95.0, 1305000, 'a78413b6-aed2-4fbb-8ecb-0ed9ca3222cb')]
GET /admin/ -> 302 /admin/login/
```

## 4. Mobile React Native / Expo (`app_mobile/`)

- Créé par `npx create-expo-app@latest app_mobile --template blank` (467 paquets, 23 min ;
  npm signale 3 vulnérabilités « moderate » dans des dépendances de l'outillage Expo), puis
  `npx expo install react-dom react-native-web` (react-dom 19.3.0, react-native-web ^0.21.4).
- `src/config.js` : URL de l'API + identifiants d'un **compte de démonstration** commentés comme non secrets.
- `src/service.js` : `login` + `estimate`, `AbortController` 8 s, erreurs typées
  (`auth` 401, `donnees` 422, `debit` 429, `reseau`, `delai`, `serveur`) avec la référence X-Request-ID.
- `App.js` : un écran à quatre états (formulaire, chargement, résultat avec prix / fourchette /
  référence, erreur), sélecteurs à puces ville/type, interrupteurs jardin/parking/piscine,
  reconnexion automatique unique si le jeton a expiré.

`node essai.mjs` (couche service sans écran ; `muet.py` lancé sur 8998, rien sur 8299) :

```
[OK ] 1 temoin -> prix=1305000 DH [1071000-1540000] modele="immo-prix v9 (boosting_monotone)" X-Request-ID=9019a137-8d4b-47a3-bf79-e2e415536d62 (230 ms)
[ERR] 2 surface -5 -> code=donnees statut=422 message="Donnees refusees : verifiez les valeurs saisies (surface 10-2000 m2, etc.)." ref=16359c02-8fdb-4ccb-bb3d-7eac9fe43342 (26 ms)
[ERR] 3a mauvais mot de passe -> code=auth statut=401 message="Session invalide ou identifiants incorrects. Reconnectez-vous." ref=bde755e4-18e0-4c9f-ae26-2db4ba3735db (1794 ms)
[ERR] 3b jeton invalide -> code=auth statut=401 message="Session invalide ou identifiants incorrects. Reconnectez-vous." ref=810b81d2-1102-4637-844a-50a55e11c4f2 (43 ms)
[ERR] 4 API arretee (8299) -> code=reseau statut=null message="Service injoignable : verifiez votre connexion ou que l'API est demarree." (20 ms)
[ERR] 5 API muette (8998, delai 3 s) -> code=delai statut=null message="Le service ne repond pas (delai de 3 s depasse)." (3015 ms)
2026-12-18 21:46:20,686 INFO request_id=9019a137-8d4b-47a3-bf79-e2e415536d62 POST /v1/estimate status=200 duration_ms=211.5
```

`muet.py` : `muet : connexion acceptee de ('127.0.0.1', 51863)` — la connexion est bien
établie puis abandonnée par le client au bout de 3 s (et non une erreur réseau immédiate).

`node essai_429.mjs` (limite de l'API : 30 estimations/minute/compte) :

```
appel 31 -> code=debit statut=429 message="Trop de demandes. Patientez une minute puis reessayez." ref=cd718957-41f3-4456-b778-09e257e7d912
```

Compilation web (`CI=1 npx expo export --platform web`, code de sortie 0) :

```
Web Bundled 39864ms index.js (196 modules)
_expo/static/js/web/index-daa670857383cfe8f60a9d4a758bd064.js (414KB)
Files: favicon.ico (15KB), index.html (1.2KB), metadata.json (49B)
Exported: dist
```

Node affiche l'avertissement `MODULE_TYPELESS_PACKAGE_JSON` pour `src/*.js` (syntaxe ES module
détectée automatiquement) ; sans effet sur les résultats, `package.json` n'a pas été passé en
`"type": "module"` pour ne pas perturber Metro.

## 5. Conteneur `immo-api:tp11`

```
$ docker build -t immo-api:tp11 .         -> EXIT=0 (naming to docker.io/library/immo-api:tp11), image 998MB
$ docker run -d --name immo-api-tp11 -p 8200:8000 -e JWT_SECRET=... -e ADMIN_EMAIL=... -e ADMIN_PASSWORD=... \
             -e ORIGINES_AUTORISEES=http://localhost:8081 -e OMP_NUM_THREADS=1 immo-api:tp11
GET /health -> {"statut":"ok","modele_charge":true,"version_modele":"immo-prix v9 (boosting_monotone)","version_api":"2.0","hote":"bcac6cb1fb4b"}
immo-api-tp11 immo-api:tp11 Up About a minute 0.0.0.0:8200->8000/tcp
```

Après recréation des deux comptes dans la base neuve du conteneur, **mêmes programmes, même
adresse, aucun code modifié** :

```
[OK ] 1 temoin -> prix=1305000 DH [1071000-1540000] modele="immo-prix v9 (boosting_monotone)" X-Request-ID=a8e059bf-8f8c-4a36-a57a-b03bdcb2c924 (6910 ms)
[ERR] 2 surface -5 -> code=donnees statut=422 ... ; 3a/3b -> auth 401 ; 4 -> reseau ; 5 -> delai (3033 ms)
[runserver] HTTP 200 prix=1305000 request_id=db40b49a-f00d-4677-a02e-93b0f8ef48cd erreur=None
--- docker logs immo-api-tp11 | grep request_id
2026-12-18 22:02:44,366 INFO request_id=a8e059bf-8f8c-4a36-a57a-b03bdcb2c924 POST /v1/estimate status=200 duration_ms=6527.1
2026-12-18 22:02:57,306 INFO request_id=db40b49a-f00d-4677-a02e-93b0f8ef48cd POST /v1/estimate status=200 duration_ms=1285.6
$ docker rm -f immo-api-tp11   (image conservee)
```

La 1re prédiction du conteneur (démarrage à froid, machine chargée) prend 6,5 s : elle tient
dans le délai mobile de 8 s mais dépasserait le `timeout=5` de Django — d'où l'intérêt d'un
échauffement au démarrage (fait dans `web_flask/modele.py`).

## Constat de performance (mesuré)

Sous CPU à 100 % (Docker Desktop + autres processus), `/v1/estimate` prenait 8 à 14 s
(`duration_ms=14120.0`, `14705.7`, `8179.5`) et Django échouait sur son délai de 5 s.
Mesure isolée `construire + predict` : 7,4 s / 1,3 s / 5,1 s par défaut contre
0,82 s / 0,12 s / 0,10 s avec `OMP_NUM_THREADS=1` (contention des threads OpenMP de
`HistGradientBoostingRegressor`). Après relance de l'API avec cette variable :
143-230 ms par estimation. Corrigé par configuration (`lancer_api.sh`, `-e` Docker), sans
toucher `api/main.py`.

## 6. Plan de tests (8 lignes du TP11 adaptées)

| # | Situation | Entrée | Attendu | Flask v1 | Flask v2 | Django | Mobile (`essai.mjs`) | Conteneur |
|---|---|---|---|---|---|---|---|---|
| 1 | Dossier témoin | bien de référence | 1 305 000 DH [1 071 000 - 1 540 000] + référence | 1 305 000 | 1 305 000 | 1 305 000, request_id dans le journal | 1 305 000, X-Request-ID dans le journal | 1 305 000 (mobile + Django), ids dans `docker logs` |
| 2 | Valeur hors bornes | surface -5 | refus clair, pas de prix | **353 000 DH (faux)** | refusé / 422 JSON | refusé par le formulaire, 0 appel API | 422 -> « Données refusées » | 422 |
| 3 | Valeur non numérique | surface "abc" | refus | refusé | refusé | refusé (FloatField) | clavier numérique ; sinon `Number("abc")`=NaN est sérialisé en `null` (non testé contre l'API) | — |
| 4 | Identifiants / jeton invalides | mauvais mot de passe ; jeton forgé | 401, message « reconnectez-vous » | s.o. (pas d'auth) | s.o. | non testé (le compte de service est fixe ; `raise_for_status` conduirait à « indisponible ») | 401 -> code `auth` (2 cas) | 401 (2 cas) |
| 5 | API arrêtée | port 8299 | message clair, pas de plantage | s.o. (modèle local) | s.o. | « Service d'estimation indisponible » | « Service injoignable » (20 ms) | idem |
| 6 | API muette / trop lente | `muet.py` 8998 | abandon après le délai | s.o. | s.o. | `timeout=5` (constaté réellement : ReadTimeout sous charge -> message « indisponible ») | abandon à 3015 ms, code `delai` | 3033 ms |
| 7 | Trop de requêtes | 40 estimations en rafale | 429 « patientez » | s.o. | s.o. | non testé | appel 31 -> 429, code `debit` | — |
| 8 | Mode avion / perte réseau sur téléphone | — | message réseau, données saisies conservées | — | — | — | **Non testable sans téléphone** (aucun appareil ni émulateur disponible ; le cas réseau est couvert par la ligne 5) | — |

## 7. Réponses aux 10 questions du TP11

L'énoncé du TP11 n'est pas présent dans le dépôt ; les questions sont reformulées d'après
le thème du TP.

1. **Modèle dans le site (Flask) ou derrière une API ?** Dans le site c'est simple et rapide
   (pas de réseau), mais chaque client recharge le modèle, en duplique la version et la
   validation. Derrière l'API, un seul modèle, une seule validation, un seul journal : Django
   et le mobile n'ont jamais de `.pkl`.
2. **Pourquoi la v1 Flask est-elle dangereuse ?** Surface -5 -> 353 000 DH : le modèle
   extrapole sans erreur. Il faut des bornes métier, identiques à celles de l'API.
3. **Pourquoi valider à la fois dans le client et dans l'API ?** Le client valide pour le
   confort (refus immédiat, 0 appel API dans Django) ; l'API valide pour la sécurité, car
   n'importe qui peut l'appeler sans passer par le formulaire (`essai.mjs` envoie -5 -> 422).
4. **Flask ou Django ?** Flask : micro-framework, idéal pour un prototype ou un service.
   Django : ORM + migrations, formulaires validés, admin, CSRF et tests intégrés — adapté à un
   site avec historique et utilisateurs (`Verification`, admin en lecture seule).
5. **Pourquoi `timeout` et `AbortController` ?** Sans délai, une API muette bloque le site ou
   l'écran indéfiniment. Mesuré : abandon propre à 3,0 s sur le serveur muet.
6. **Pourquoi une couche service ?** `service.js` / `service.py` isolent l'URL, le jeton et la
   traduction des erreurs ; l'écran ne connaît que des messages. On peut ainsi la tester sans
   écran (`essai.mjs`) et changer d'API sans toucher l'interface.
7. **Secrets dans une appli mobile ?** Tout ce qui est embarqué est lisible : on n'y met qu'un
   compte de démonstration sans droits ; en production, l'utilisateur se connecte et le jeton
   va dans `expo-secure-store`. Côté Django, les identifiants du compte de service sont dans un
   `.env` non commité.
8. **À quoi sert CORS ?** Le navigateur n'autorise l'appel de l'API depuis une page web que si
   l'API accepte l'origine : 8081 autorisée, 9999 refusée (400). Une appli native n'est pas
   soumise à CORS ; ce n'est pas une protection d'authentification.
9. **À quoi sert X-Request-ID ?** C'est la référence affichée à l'utilisateur (et enregistrée
   dans Django) qui permet de retrouver la ligne exacte du journal de l'API, y compris dans
   `docker logs`.
10. **Qu'est-ce qui change en passant au conteneur ?** Rien pour les clients (même adresse,
    même contrat, même prix) ; la configuration passe par `-e`. Points d'attention : base
    neuve (comptes à recréer), démarrage à froid plus lent (6,5 s), réglage des threads.

## Problèmes non résolus / limites

- Port 5050 occupé par l'application Flask du TP10 (autre processus, non arrêté) : tests
  Flask faits sur 5051 via `FLASK_PORT`.
- Mode avion non testé (pas de téléphone ni d'émulateur) ; aucun binaire Android/iOS signé.
- `npx expo start --web` (serveur de dev 8081) non lancé : la compilation web est prouvée par
  `expo export`, la politique CORS par `verifier_cors.py`.
- 3 vulnérabilités npm « moderate » dans l'outillage Expo, non corrigées (`npm audit fix
  --force` imposerait des changements cassants).
- Démarrage à froid du conteneur (6,5 s) supérieur au délai Django de 5 s : un premier appel
  Django juste après le démarrage afficherait « indisponible ».
