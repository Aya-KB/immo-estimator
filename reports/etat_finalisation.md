# Etat de finalisation - ImmoAI

Mise a jour: 14 decembre 2026. Audit des TPs et preuves dans `reports/conformite_tps.md` et les bilans TP individuels.

## Etat de l'application

- Interface React/Vite et API FastAPI disponibles sur Kubernetes Docker Desktop: API 4/4 pods et frontend 2/2 pods prets. Assistant accessible sur `http://localhost:8080/assistant`; le correctif d'affichage et la nouvelle compilation sont deployes.
- API avec JWT, roles, validation, journalisation et identifiant de requete; pipeline DVC et suivi MLflow actifs.
- Verifications executees: `pytest -q` donne 17 tests passes et un avertissement Starlette; le rejeu MLflow a accepte R2 DH=0,9711 et cree la version 11. Les alias staging=10 et production=9 sont inchanges.

## Couverture des TPs

- TP01-03: outils, pipeline et registre MLflow appliques; staging et rollback verifies.
- TP04: pipeline, cache, trois experiences `dvc exp` et restauration `dvc pull` depuis une copie locale verifies. Les resultats sont dans `reports/dvc/tp04_experiences.md`. Le remote partage externe n'est pas configure.
- TP04bis: demonstration Git executee dans un depot temporaire.
- TP05: FLAML et schema de comparaison KNIME fournis; il reste a assembler et executer le workflow sur le poste. Orange est bloque par Windows Application Control.
- TP06: FLAML/H2O et API de comparaison mesures.
- TP07: flow Prefect execute; importer et deployer les flows Node-RED sur le PC.
- TP08: methodes XAI Python presentes; schema Orange Explain fourni et a valider dans Orange.
- TP09: deploiement Kubernetes local verifie.
- TP10: API REST, authentification, validations et variante Flask appliquees. HTTPS/MITM et charge restent a valider sur un Ingress TLS ou un environnement partage configure.
- TP11: interface web React responsive livree. Client mobile natif non implemente.

## Actions restantes

1. Ouvrir KNIME Analytics Platform et assembler les noeuds de `reports/knime/tp05_workflow.md`; importer puis deployer `nodered/flows.json` dans Node-RED.
2. Pour tester un clone DVC depuis un autre poste, choisir un remote partage et fournir son URL et ses identifiants hors depot.
3. Pour finir les essais TLS/MITM et de charge, choisir/configurer l'Ingress TLS ou le reverse proxy de validation.
4. Si le TP11 exige une application native, ajouter un client mobile distinct; le site React est responsive mais n'est pas un binaire mobile natif.

## Lancement Compose

Le fichier `.env.example` donne les noms de variables necessaires. Creer un `.env` local avec `ADMIN_EMAIL`, `ADMIN_PASSWORD` et un `JWT_SECRET` aleatoire d'au moins 32 caracteres, puis lancer `docker compose up -d --build`. Ne pas reutiliser des valeurs d'exemple en production.
