# Audit de conformité des TPs — application ImmoAI

Audit séquentiel des supports TP01 à TP11 et des livrables du dépôt. Les bilans détaillés sont dans `reports/tpNN_bilan.md`; Orange et Node-RED doivent être ouverts et validés par l'étudiant sur son PC. KNIME est exclu du périmètre à la demande de l'étudiant. « Appliqué » signifie que le code, le schéma ou la preuve correspondant existe; cela ne signifie pas que chaque interface locale a été exécutée.

| TP | État | Éléments appliqués et preuve | Reste réel |
|---|---|---|---|
| TP01 — boîte à outils MLOps | Appliqué localement | Comparaison CV 11 modèles; pipeline accepté (R² DH 0,9711); MLflow `immo-prix` v10 en staging. |
| TP02 — pipeline simple | Appliqué et exécuté | DVC et quality gate accept/refus vérifiés; `mlflow run .` a terminé les trois étapes et enregistré la version 11, sans modifier les alias staging (10) et production (9). |
| TP03 — MLflow/artefacts | Appliqué localement | Promotion v10 staging, rollback vérifié vers v9 production, signature conforme; endpoint MLflow staging a répondu HTTP 200 à deux lignes. |
| TP04 — DVC | Appliqué localement, remote partagé partiel | Pipeline/cache, clone et `dvc pull` local vérifiés (empreinte restaurée identique); trois expériences DVC exécutées, voir `reports/dvc/tp04_experiences.md`. | La synchronisation avec un stockage partagé externe demande une URL/identifiants. |
| TP04bis — Git | Démonstration reproductible | Script de TP dans un dépôt temporaire indépendant; commit/tag, branches, conflit, revert, push/clone, bundle et tableau Git/DVC. | Le script a été exécuté; intégrer les preuves générées au dossier de remise si le professeur demande des captures. Aucun commit n'a été créé sur le dépôt principal. |
| TP05 - AutoML/low-code | Partiel, schema KNIME fourni | FLAML et CV presents; schema KNIME de comparaison lineaire, Random Forest et Gradient Boosting dans `reports/knime/tp05_workflow.md`. | Assembler, executer et enregistrer le workflow KNIME sur le poste; Orange est bloque par Windows Application Control. |
| TP06 — AutoML et déploiement | Appliqué localement | FLAML/H2O sauvegardés; API de comparaison dataframe-split; 20/20 requêtes réussies chacune. Médianes 92 ms FLAML et 470 ms H2O; panne simulée enregistrée. | Relancer les mesures si les versions machine/environnement changent; le modèle H2O démarre son runtime Java local. |
| TP07 — workflows | Flow Prefect vérifié, Node-RED partiel | Flow `fine-myna` exécuté jusqu'au quality gate accepté; lanceur `run_tp07.ps1`; `nodered/flows.json` contient le déclencheur et la vérification santé. | Importer/déployer les flows Node-RED sur le PC et prendre les captures d'interface si requises. |
| TP08 — XAI | Appliqué en Python, Orange partiel | SHAP, permutation, PDP/ICE, surrogate, LIME, contrefactuel descriptif et groupes Fairlearn; démo fuite corrigée avec même split et estimateur. | Rejouer le schéma Orange Explain si l'extension est disponible; capturer l'interface. Les données sont simulées et les groupes ne certifient pas l'équité réglementaire. |
| TP09 — Kubernetes | Déployé et vérifié | Scénario de cycle dans `reports/tp09_validation.md`; nouvelles images API 1.9 (4/4 pods prêts) et frontend 1.14 (2/2 prêts) déployées. Le port-forward `localhost:8080` sert le nouveau hash d'assets. |
| TP10 — API REST sécurisée | Partiel, code local complété | FastAPI et variante pédagogique Flask, JWT/Bearer, validation stricte, tailles bornées, IDs de requête, logs, limites de débit, secrets et manifests. Les essais Flask autorisé/refusé/entrée invalide passent. | HTTPS/MITM et charge doivent être exécutés sur l'Ingress TLS final; aucun faux résultat TLS n'est revendiqué. `compose.yaml` documente le démarrage local. |
| TP11 — web/mobile | Adapté et vérifié | Application React/Vite responsive intégrée à FastAPI; erreurs corrélées par `X-Request-ID`; frontend et API construits/déployés. | Le client natif mobile n'est pas implémenté. Les frameworks web alternatifs ne font pas partie de l'application retenue. |

## Outils que l'étudiant doit lancer sur son PC

- **Docker Desktop / Kubernetes** : `compose.yaml` et `k8s/`; images API 1.9 et frontend 1.14 construites et déployées sur le cluster `docker-desktop`.
- **Node-RED** : importer `nodered/flows.json`, installer les modules déclarés dans `nodered/package.json`, puis Deploy.
- **KNIME** : assembler et executer le schema `reports/knime/tp05_workflow.md`; Orange est remplace car Windows bloque sa DLL native.
- **MLflow/Prefect** : commandes et dépendances consignées dans les bilans TP01–TP07 et `requirements-workflows.txt`; le flow Prefect se relance avec `run_tp07.ps1`.
- **Docker Compose** : copier `.env.example` vers `.env` puis définir ses secrets locaux avant `docker compose up --build`. Le `.env` présent n'a pas été modifié, car sa ligne unique ne respecte pas `NOM=valeur` et peut contenir une valeur privée.

Les contrôles automatiques disponibles ont été exécutés pendant l'audit; un test logiciel ne remplace pas les captures exigées par un TP d'interface graphique. Voir aussi `reports/etat_finalisation.md` pour l'état de l'application et ses limites métier.
