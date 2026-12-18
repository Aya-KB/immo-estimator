# TP07 — Orchestration : Prefect (serveur, work pool, déploiement planifié) et Node-RED

Exécution réelle du 18/12/2026 sur le poste Windows (Prefect 3.9.6, Node-RED 5.0.9, Node.js 26, MLflow 3.18). Données simulées.

## 1. Prefect : serveur, work pool, déploiement, worker

| Élément | Valeur réelle |
|---|---|
| Serveur | `prefect server start --host 127.0.0.1 --port 4200`, `PREFECT_API_URL=http://127.0.0.1:4200/api`, base SQLite `reports/prefect/prefect-local.db` |
| Work pool | `pool-immo`, type `process`, limite de concurrence 1 (deux entraînements ne s'écrasent pas) |
| Déploiement | `ImmoAI-Maroc-TP07-deploye/immo-hebdo` (id `7e77d61f-4560-42a3-924f-d1b90c7361c6`), créé par `src/flux_prefect_deploy.py` (`flow.from_source(...).deploy`) |
| Planification | cron `0 6 * * 1` (lundi 06:00) : 3 runs `SCHEDULED` créés par le serveur (prochain le lundi 21/12) |
| Worker | `prefect worker start --pool pool-immo --name worker-immo` |
| Flow | `préparer → entraîner → évaluer → valider le seuil` (tâches de `src/flux_prefect.py`, retries=1) ; paramètre optionnel `seuil_r2_dh` qui remplace le seuil de `params.yaml` **pour un run seulement** (`params.yaml` inchangé) |

États réels relevés avec `prefect flow-run ls` (copie : `reports/prefect/tp07_flow_runs.txt`) :

| Flow run | Déclenchement | Paramètres | R² DH candidat | Règle qualité | État |
|---|---|---|---:|---|---|
| `notorious-teal` | `prefect deployment run` | aucun (seuil 0,90 de params.yaml) | 0,9711 | acceptée | **COMPLETED** |
| `vigorous-mammoth` | `prefect deployment run --param seuil_r2_dh=0.99` | seuil 0,99 | 0,9711 | **refusé** : « R² DH 0.9711 < seuil 0.99 » | **FAILED** |
| `classy-inchworm` | API REST (curl, test de l'endpoint) | aucun | 0,9711 | acceptée | **COMPLETED** |
| `tough-bonobo` | **Node-RED flux 1** (POST `/inject`) | aucun, tag `node-red` | 0,9711 | acceptée | **COMPLETED** |
| `hulking-macaw`, `athletic-mongrel`, `blond-sunfish` | cron `0 6 * * 1` | — | — | — | SCHEDULED |

## 2. Node-RED (`nodered/flows.json`, ancien fichier conservé dans `nodered/flows_ancien.json`)

**Flux 1 — « TP07 - Déclencher Prefect »** : `inject` → `http request` POST `http://127.0.0.1:4200/api/deployments/7e77d61f-…/create_flow_run` → `change` (résumé JSONata : code HTTP, nom, id, état, date) → `debug`.
Sortie réelle : `{ http: 201, flow_run: 'tough-bonobo', etat: 'Scheduled', … }`, puis le run est passé `COMPLETED` dans Prefect.
(Un premier appel a reçu `http: 503` du serveur Prefect pendant que les flows XAI écrivaient dans la base SQLite ; le second appel a réussi.)

**Flux 2 — « TP07 - Surveiller le modèle »** : `inject` toutes les 10 s (corps `dataframe_records` aux 25 colonnes de la signature MLflow) → `http request` POST `http://127.0.0.1:8101/invocations` → `switch` sur `msg.statusCode` avec trois règles explicites (`== 200`, `400–499`, `>= 500`, sans « otherwise ») → `change` (prix en DH = e^log_prix, JSONata) → `debug`.
`catch` limité au nœud `http request` → `change` horodaté (`$now()` + « ALERTE … ») → `debug` + `file` en ajout vers `reports/alertes_tp07.log`.

Service modèle : `immo-prix@production` (version 9) servi sur le port 8101 par `src/servir_modele_tp07.py` (même serveur de scoring que `mlflow models serve`, car sur ce poste `mlflow models serve` échoue : **WinError 4551, Windows Application Control bloque `uvicorn.exe`** lancé en sous-processus).
Réponse réelle : `{"predictions": [14.105163977765692]}` → Node-RED affiche `prix_dh: 1335964`.

**Panne simulée** : arrêt du service 8101 à 21:57:40 → 12 lignes réelles dans `reports/alertes_tp07.log` de 21:57:47 à 21:59:37, par exemple :
`2026-12-18T21:57:47.443Z ALERTE modele immo-prix@production indisponible (http://127.0.0.1:8101/invocations) : RequestError: connect ECONNREFUSED 127.0.0.1:8101`.
Redémarrage → retour `Modele OK` à 21:59:47.

Vérification : Node-RED lancé en mode réel (`node-red -u <userDir temporaire> -s settings_tp07.js`, `flowFile` = `nodered/flows.json`, port **1881** car le 1880 était occupé par une instance Node-RED déjà ouverte), `GET /flows` = 17 nœuds (`inject, http request, change, switch, catch, file, debug, tab`), flux 1 déclenché par `POST /inject/tp07_f1_inject`.

## 3. Comparaison Prefect / Node-RED / CI

| Outil | Déclenchement | Rôle dans ImmoAI | Échec et traçabilité |
|---|---|---|---|
| Prefect | cron hebdomadaire `0 6 * * 1`, `prefect deployment run`, API REST | Orchestrer préparation → entraînement → évaluation → règle qualité R² DH | Run `FAILED` si la règle refuse le candidat ; logs, états et paramètres dans l'UI `:4200` |
| Node-RED | Bouton inject, minuteur 10 s | Déclencher Prefect par HTTP ; surveiller le service modèle MLflow | Debug + statut des nœuds ; alertes horodatées dans `reports/alertes_tp07.log` |
| CI/CD/CT (GitHub Actions) | Push / pull request (ci.yml, cd.yml), réentraînement (ct.yml) | Tests, qualité du code, build/déploiement, entraînement continu | Échec de job visible sur la PR (`.github/workflows/ci.yml`, `cd.yml`, `ct.yml`) |

## Relancer

```powershell
$env:PREFECT_API_URL = 'http://127.0.0.1:4200/api'
prefect server start --port 4200                     # terminal 1
prefect work-pool create pool-immo --type process    # une fois
python src\flux_prefect_deploy.py                    # crée/maj le déploiement planifié
prefect worker start --pool pool-immo                # terminal 2
prefect deployment run 'ImmoAI-Maroc-TP07-deploye/immo-hebdo'
prefect deployment run 'ImmoAI-Maroc-TP07-deploye/immo-hebdo' --param seuil_r2_dh=0.99   # -> Failed
$env:MLFLOW_TRACKING_URI = 'sqlite:///c:/immo/immo-estimator/mlflow.db'
python src\servir_modele_tp07.py --port 8101          # terminal 3
node-red --userDir nodered                            # terminal 4, puis http://127.0.0.1:1880
```

Lancer Prefect depuis un dossier sans `.env` (par exemple `%TEMP%`) évite les avertissements `python-dotenv` dus au `.env` applicatif.
Si l'ID du déploiement change (base Prefect recréée), mettre à jour l'URL du nœud « POST create_flow_run ».
L'éditeur Node-RED doit rester lié à 127.0.0.1.
