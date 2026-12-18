# TP03 — Modèles et artefacts MLflow

## Vérification

| Étape / livrable | État | Preuve ou reste |
|---|---|---|
| Paramètres, métriques, tags et artefacts | Présents dans le code | `src/entrainer_complet.py` journalise les paramètres, métriques CV, dataset, commit Git, état sale du dépôt et artefacts d’évaluation disponibles. |
| Signature et environnement du modèle | Configurés dans le code | `infer_signature`, `input_example` et `mlflow.sklearn.log_model`. La fiche de modèle exportée est `models/prod/meta.json`. |
| Registre, versions, alias et rollback | Vérifiés en live | `immo-prix` v10 en staging, v9 en production. `src/registre.py` a promu v10 pendant la démonstration puis restauré v9; les prédictions avant/après rollback ont été comparées. |
| Service HTTP du modèle promu | Vérifié | Le modèle staging a servi deux lignes sur `127.0.0.1:5001/invocations` avec HTTP 200. Le serveur de contrôle a ensuite été arrêté. |
| Appel invalide et captures | Partiel | La signature valide est contrôlée par le script de promotion; la capture d’écran d’interface reste à faire seulement si demandée par le cours. |

## Réponses au compte rendu

1. Un paquet MLflow contient le fichier sérialisé, `MLmodel` (flavors et signature), les dépendances (`requirements.txt`, `python_env.yaml` ou environnement Conda) et éventuellement un exemple d’entrée. La signature décrit les colonnes et types acceptés.
2. Une version est un artefact immuable et numéroté. Un alias est une étiquette mobile, comme `production`, que le service charge sans connaître le numéro. On déplace l’alias pour promouvoir ou revenir à une version antérieure.
3. Pour expliquer une décision passée, retrouver le run et son commit, ses paramètres, les métriques, la version/empreinte des données, la signature, les dépendances, le modèle et les artefacts d’évaluation.
4. Le commit identifie le code; la version/empreinte DVC identifie les données. Sans les deux, le run ne permet pas de reconstruire la même expérience.
5. La signature permet de contrôler le contrat d’entrée avant l’inférence et de renvoyer une erreur de validation lisible plutôt qu’un échec obscur dans le modèle.

## Rejeu sur Windows

```powershell
.\.venv\Scripts\mlflow.exe server --host 127.0.0.1 --port 5000 --backend-store-uri sqlite:///mlflow.db --default-artifact-root ./mlartifacts
```

Dans un second terminal, `\.venv\Scripts\python.exe src\entrainer_complet.py` entraîne le candidat final et l’enregistre en staging. Consulte `docs\mlflow-runbook.md` pour servir l’alias sans l’exposer au réseau.
