# Conformité aux TP01 à TP11 — état au 18 décembre 2026

Chaque ligne renvoie à une preuve exécutée. Données **simulées** (2 000 biens). Outil low-code retenu : **Orange** (KNIME écarté).

| TP | État | Preuves principales |
|---|---|---|
| TP01 boîte à outils | Fait | MLflow (registre `immo-prix`, versions 1 à 11), comparaison CV de 11 modèles, `run_tp01.ps1` |
| TP02 pipeline | Fait | 3 étapes + quality gate (refus = code de sortie ≠ 0), `MLproject`, runs imbriqués |
| TP03 MLflow | Fait | signature, alias production=v9 / staging=v10, retour arrière démontré |
| TP04 DVC | Fait | pipeline DVC à 5 étapes (dont `valider`), `dvc exp`, tags Git `v1` `v2` `v3`, clone + `dvc pull` |
| TP04bis Git | Fait | `reports/tp04bis/` : `historique.txt`, `atelier.bundle` (vérifié), tableau Git ↔ DVC des 18 commandes |
| TP05 AutoML/low-code | Fait | FLAML 3 budgets ; **Orange** : 6 learners, CV 5 plis + test (`reports/orange/resultats_orange.md`) |
| TP06 AutoML déployé | Fait | H2O + FLAML servis, latences, panne ; comparés **chacun à la référence** (`reports/automl/automl_vs_reference.md`) |
| TP07 workflows | Fait | Prefect : déploiement cron `0 6 * * 1`, worker, runs COMPLETED/FAILED ; Node-RED : bouton + surveillance + `alertes_tp07.log` |
| TP08 XAI | Fait | SHAP, permutation, PDP/ICE, LIME, contrefactuel, Fairlearn, fiche modèle, garde-fou Prefect, Orange Explain, H2O (`h2o_xai.md`), `influence_entrees.md` |
| TP09 Kubernetes | Fait | API 2.3 (4 pods), front 2.2 (2 pods), mise à jour progressive, retour arrière, auto-réparation |
| TP10 API sécurisée | Fait | `tp10-securite/bilan-tp10.md` : Flask 500 / FastAPI 422, charge, espion HTTP/HTTPS, dictionnaire, inondation, secrets Docker, non-root |
| TP11 web/mobile | Fait | `tp11-applications/bilan-tp11.md` : Flask v1/v2, Django + historique, app Expo (5 situations), conteneur, CORS |
| CI/CD/CT | Fait | `.github/workflows/ci.yml`, `cd.yml`, `ct.yml`, `scripts/deployer.ps1` |

## Ce qui reste à faire par l'étudiant (interfaces graphiques)

- **Captures d'écran** : Orange (ouvrir `reports/orange/tp05_comparaison_6_learners.ows` et `tp08_explain.ows`), interfaces Prefect et Node-RED, MLflow, application.
- **Node-RED** : l'instance ouverte sur le port 1880 garde les anciens flux en mémoire. La redémarrer (`node-red --userDir nodered`) **avant** de cliquer sur Deploy, sinon elle réécrit `nodered/flows.json`.
- **Mobile** : le mode avion et la production d'un APK n'ont pas été testés (pas de téléphone ni d'émulateur).
- **CT sur GitHub** : il faut un remote DVC accessible en ligne (secret `DVC_REMOTE_URL`) ; en local, le CT tourne via Prefect.
