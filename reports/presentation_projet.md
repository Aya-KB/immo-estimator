# ImmoAI Maroc — support de présentation

## Objectif

Prototype pédagogique d'estimation immobilière au Maroc, avec historique privé, simulations, rapports PDF et assistant documentaire. Le jeu contient des données simulées; les prix ne sont ni des transactions ni des estimations certifiées du marché réel.

## Parcours de démonstration

1. Accueil: aperçu des outils et estimations récentes.
2. Estimer un bien, afficher le prix/fourchette et télécharger le PDF.
3. Comparer plusieurs estimations, puis essayer les simulateurs de financement.
4. Utiliser Bibliothèque: favoris, dossiers et notes liées à une estimation.
5. Cliquer sur le bouton flottant animé **Copilote**, envoyer une question et montrer les sources et l'historique.
6. Profil: modifier les informations ou le mot de passe; admin: gérer les comptes et les rôles, sans supervision live Kubernetes/MLflow.

## Architecture et livrables techniques

React/Vite/Nginx, API FastAPI avec JWT et SQLite, modèles scikit-learn et registre MLflow, pipeline DVC avec quality gate, Prefect/Node-RED, Docker et Kubernetes.

- CV: 11 algorithmes; résultat principal `reports/resultats/comparaison_cv.md`.
- FLAML TP05: budgets 10/60/120 secondes dans `reports/automl/flaml_budgets/`.
- H2O/FLAML TP06: runs MLflow, endpoints locaux, mesures p50/p95 et test d'indisponibilité sous `reports/automl/`.
- XAI: SHAP, permutation, PDP/ICE, LIME, Fairlearn descriptif, surrogate, contrefactuel et démonstration de fuite sous `reports/explainabilite/`.
- DVC: `dvc.yaml`, `dvc.lock`, quality gate et remote local.
- TP09: rollback et auto-réparation testés en namespace isolé; compte rendu `reports/tp09_validation.md`.
- Conformité détaillée: `reports/conformite_tps.md`; compléments: `docs/tp-complementaires.md`.

## Limites à annoncer

Tous les scores décrivent des données artificielles. Les métriques Fairlearn par ville/type ne sont pas une certification d'équité. KNIME n'est pas installé et son export `.knwf` manque; HTTPS/MITM doit être contrôlé sur un Ingress TLS réel. Data Drift, la supervision live Kubernetes/MLflow dans l'admin, le client mobile natif et le sujet médicaments sont exclus du périmètre.
