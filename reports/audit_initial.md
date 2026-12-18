# Audit initial et bilan de finalisation — ImmoAI Maroc

Audit du dépôt existant, des dépendances, des scripts ML/MLOps, de l'API, des composants React et des fichiers Docker/Kubernetes. Les changements réutilisent le projet, ses modèles et ses parcours existants.

## Terminé et vérifié

- Modèle d'estimation et comparaison de 11 algorithmes, validation croisée à cinq plis, métriques conservées, registre MLflow local et artefacts exportés. Modèle servi : `immo-prix` v9.
- Comparaisons FLAML/H2O et workflow Orange conservés sous `reports/`; SHAP individuel/global, permutation, analyse d'erreurs et Model Card archivés.
- Pipeline DVC à trois étapes et workflow Prefect exécuté; mesures sauvegardées dans `reports/prefect/metrics.json`.
- API FastAPI JWT avec rôles, profil, estimation, fourchette, explication, historique, comparaison, PDF privé, favoris, bibliothèque, assistant, statistiques et endpoints admin.
- Application React responsive : accueil/dashboard, estimation, simulateurs, assistant animé, bibliothèque, profil, marché et interface admin. Les parcours sont reliés à l'API; le build Vite passe.
- Tests automatisés : 15 réussis. Déploiement local Kubernetes vérifié : API 1.7 en 4/4 et frontend 1.8 en 2/2; connexion, API/base/modèle, estimation, PDF et assistant contrôlés en HTTP.
- `compose.yaml` décrit l'API, le frontend, les contrôles de santé et le stockage persistant; syntaxe Compose/YAML validée. Le démarrage Compose n'a pas été exécuté.

## Présent mais limité

- Les 2 000 observations sont simulées. Les métriques ne mesurent donc pas la performance sur des ventes réelles au Maroc.
- Le registre MLflow et les alias staging/production/retour arrière sont couverts par les scripts et l'historique d'artefacts; le serveur MLflow n'est pas branché au tableau admin en direct.
- L'admin consulte l'état API, la base, le modèle, le rapport Prefect local et les erreurs récentes. La télémétrie des pods et des exécutions externes n'est pas reliée en direct.
- Le marché affiché est simulé et étiqueté comme tel. Le dashboard n'invente pas de valeur de drift; le statut est `non_configure`.
- L'interface s'adapte au mobile, mais il n'existe pas de binaire Android/iOS natif.
- Les PDFs TP ont été associés à leurs sujets par nom. L'environnement ne dispose pas d'un extracteur PDF utilisable pour une comparaison exhaustive, consigne par consigne.

## Non implémenté ou hors périmètre

- Calcul automatique du Data Drift sur des données de production.
- Gestion live des versions MLflow, historiques d'expériences et états de pipeline depuis l'interface admin.
- Récupération sécurisée d'un compte/mot de passe oublié.
- Application mobile native.
- La synthèse « projet médicaments » ne correspond pas au domaine immobilier et reste à traiter séparément si elle est exigée dans la même remise.

## Décisions de qualité

- Aucun score du jeu simulé n'est présenté comme une mesure du marché immobilier réel.
- Les visualisations de marché et les scores de modèle sont accompagnés de leur provenance/limites.
- Le modèle de production est distinct des essais AutoML; SHAP explique ses prédictions et ne les remplace pas.
- Les secrets restent dans `.env` local ou dans les Secrets Kubernetes; aucun secret n'est ajouté aux livrables.
