# Exercices TP complémentaires pour la remise ImmoAI

## TP04 — cycle de versions DVC

Le remote du dépôt est local (`.dvc_remote`) pour cette démonstration. Après une modification de données ou de paramètres :

```powershell
dvc add data/brut/immobilier_simule.csv
dvc repro
dvc push
git add data/brut/immobilier_simule.csv.dvc dvc.yaml dvc.lock params.yaml
git commit -m "Versionne le pipeline immobilier"
```

Pour restaurer une version de données, sélectionner le commit/tag Git voulu puis lancer `dvc checkout`. Pour une remise collaborative, configurer un remote objet partagé et refaire `dvc push`/`dvc pull`; un remote local ne remplace pas ce test.

## TP04bis — opérations Git

Les commits restent une opération du propriétaire du dépôt : les fichiers de travail contiennent déjà des changements avant la livraison. Avant la soutenance, examiner `git status`, stage les livrables vérifiés, effectuer un commit, créer un tag de remise, puis exercer la branche et le merge sur une copie ou une branche de TP. Ne pas résoudre un conflit en écrasant sans vérifier les deux versions.

## TP05 — KNIME

KNIME Analytics Platform n'est pas installé sur cette machine. Le workflow Orange `.ows` et les tableaux AutoML sont présents; les budgets FLAML 10/60/120 s viennent d'être exécutés et archivés dans `reports/automl/flaml_budgets/`. Il faut encore exporter un vrai `.knwf` depuis KNIME sur un poste qui possède l'application. Dans KNIME, importer `data/prepare/train.csv` et `data/prepare/test.csv`, configurer `log_prix` comme cible, entraîner trois régressions compatibles (par exemple Linear Regression, Random Forest et Gradient Boosted Trees), scorer exclusivement le test et exporter les résultats et le workflow.

## TP06 — modèles comparatifs en HTTP

`src/comparer_frameworks.py` conserve le modèle FLAML et le modèle H2O séparément sous `models/automl/`, ainsi que des exécutions MLflow distinctes du modèle de production. Sur un poste où Java/H2O sont disponibles, démarrer l'API de comparaison locale :

```powershell
.venv/Scripts/uvicorn.exe api.automl_compare:app --host 127.0.0.1 --port 8011
```

L'API charge les deux modèles une fois et expose `/flaml/invocations`, `/h2o/invocations` et `/health`. Mesurer les 30 requêtes après échauffement avec `src/benchmark_http.py` au format MLflow `dataframe_split`. Lancer aussi le benchmark vers un port fermé pour archiver les erreurs d'indisponibilité. Ces services sont des endpoints locaux de laboratoire; ils ne remplacent pas l'API produit.

Mesure exécutée (20 requêtes et 3 échauffements par modèle): FLAML médiane 92,02 ms / P95 117,33 ms; H2O médiane 470,48 ms / P95 525,71 ms. Le test d'un port arrêté a enregistré 3 échecs sur 3 requêtes. Les valeurs varient selon la machine.

## TP10 — transport et essais de charge

FastAPI utilise déjà JWT, validation de schéma, limitation de débit, secrets d'environnement et réponses d'erreur filtrées. Le service local de démonstration ne termine pas TLS. En production, placer l'API derrière un reverse proxy/Ingress TLS avec certificat géré, puis vérifier le certificat depuis un client. Garder `GROQ_API_KEY`, le secret JWT et toute clé machine dans les secrets de déploiement, jamais dans le dépôt ou le bundle React. Le test HTTPS/MITM et le benchmark de charge doivent être exécutés sur l'environnement TLS final; ils ne peuvent pas être affirmés à partir d'un endpoint HTTP local.

## TP11 — client web

L'application React est le client web retenu; les parcours utilisent le même contrat Pydantic et les erreurs API sont visibles dans l'interface. Les variantes Flask, Django et mobile du TP ne sont pas revendiquées comme réalisées; l'application native mobile est hors périmètre demandé.
