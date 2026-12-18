# TP07 — Synthèse Prefect et Node-RED pour ImmoAI

Le flow Prefect de `src/flux_prefect.py` prépare, entraîne et évalue le modèle, applique le seuil de validation configuré dans `params.yaml`, et conserve ses métriques sous `reports/prefect/`. Il a été exécuté localement : run `fine-myna` terminé, R² DH 0,9711 accepté au seuil 0,90. `run_tp07.ps1` place la base Prefect dans `reports/prefect/` et lance Prefect depuis `%TEMP%` afin qu'il ne lise pas le fichier `.env` applicatif du projet. Node-RED complète ce workflow par deux flux locaux exportés dans `nodered/flows.json`.

| Outil | Déclenchement | Usage | Échec et traçabilité |
|---|---|---|---|
| Prefect | Lancement du script Python; tâches exécutées dans l'ordre | Orchestrer les étapes ML, appliquer le seuil, conserver les journaux et résultats | Le flow échoue si une tâche ou la validation échoue; résultats archivés dans `reports/prefect/` |
| Node-RED | Bouton manuel; minuteur de 10 secondes | Relancer le flow Prefect et vérifier l'endpoint `/health` | Le panneau Debug expose l'état; l'indisponibilité de l'API est horodatée dans `reports/alertes.log` |
| CI (ex. GitHub Actions) | Modification poussée au dépôt | Vérifier automatiquement le code et les builds | Non configurée dans cette remise |

Le flux Prefect et le contrôle d'API sont adaptés au projet immobilier. Le contrôle Node-RED surveille l'API applicative; il ne remplace pas la supervision de Kubernetes ou de MLflow dans l'admin, exclue du périmètre par le propriétaire du projet.

## Lancement local

1. Depuis la racine, démarrer l'API sur `http://127.0.0.1:8000` (ou établir un port-forward vers l'API de démonstration).
2. Ouvrir un second terminal à la racine et lancer `node-red.cmd --userDir nodered`.
3. Ouvrir `http://127.0.0.1:1880`, vérifier les deux onglets exportés, puis cliquer sur **Deploy**.
4. Dans **ImmoAI - Prefect**, cliquer sur le bouton Inject pour exécuter `run_tp07.ps1` et son flow Prefect.
5. Dans **ImmoAI - Santé API**, vérifier les messages toutes les dix secondes. Pour tester l'alerte, arrêter temporairement l'API et lire `reports/alertes.log`, puis la redémarrer.

Le flux de santé dépend du port local 8000. L'éditeur Node-RED doit rester lié à localhost et ne pas être exposé sur un réseau non approuvé.
