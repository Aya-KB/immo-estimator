# Registre MLflow — contrôle, promotion et service HTTP

Le modèle est entraîné sur les colonnes du dataset immobilier simulé. Le modèle logué doit conserver son exemple et sa signature MLflow.

## Enregistrer et contrôler un candidat

1. Démarrer le serveur de tracking MLflow sur `127.0.0.1:5000` avec son backend et son stockage d'artefacts configurés.
2. Depuis la racine, exécuter `.venv/Scripts/python.exe src/entrainer_complet.py`.
3. Vérifier le score du run, puis affecter le candidat à `staging` : `.venv/Scripts/python.exe src/promouvoir_modele.py --version N`.
4. Tester l'alias de staging avec `.venv/Scripts/python.exe src/registre.py`.
5. La production n'est modifiée que sur demande explicite avec `--production`. L'alias précédent peut être restauré en réexécutant la commande avec son numéro de version.

## Démarrer un endpoint HTTP

Dans un terminal par modèle, avec MLflow installé et l'URI de tracking configurée :

```powershell
mlflow models serve -m "models:/immo-prix@staging" -p 5001 --env-manager local --host 127.0.0.1
```

Utiliser un port distinct pour chaque alias ou version. La requête au endpoint `/invocations` attend le format `dataframe_split`. Mesurer les endpoints avec `src/benchmark_http.py`; les résultats sont enregistrés dans `reports/automl/latence_http.json`.

```powershell
.venv/Scripts/python.exe src/benchmark_http.py `
  --endpoint staging=http://127.0.0.1:5001/invocations `
  --endpoint production=http://127.0.0.1:5002/invocations --n 30
```

Le même outil enregistre les refus HTTP et timeouts si un endpoint est arrêté. Laisser les endpoints locaux attachés à localhost; ne pas exposer le serveur de tracking sur le réseau public.
