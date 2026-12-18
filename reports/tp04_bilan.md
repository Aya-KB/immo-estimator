# TP04 — Versionner les données et les pipelines avec DVC

## Vérification des livrables

| Étape / livrable | État | Preuve ou action |
|---|---|---|
| Jeu suivi par DVC | Présent | `data/brut/immobilier_simule.csv.dvc`; DVC résout un remote local nommé `local`. |
| Pipeline `dvc.yaml` et lock | Présents | `preparer`, `entrainer`, `evaluer`, `quality_gate`; `dvc.lock` consigne les sorties. |
| Rejeu et cache | Vérifié | Deux `dvc repro` consécutifs ont annoncé toutes les étapes à jour. Le premier run/cache miss historique n’a pas été capturé dans cette passe. |
| Remote partagé et restauration après clone | Partiels | Le pointeur de données a été restauré avec `dvc pull` depuis une copie Git isolée; MD5 attendu et obtenu identique (`25548489266049bcb6b7088d58acfdc2`). Le stockage reste local à ce poste, sans remote partagé externe. |
| `dvc exp` | Vérifié | `pygit2` est installé dans `.venv`; trois expériences `immo-iter-260`, `immo-iter-300` et `immo-iter-340` sont enregistrées et visibles avec `dvc exp show`. |
| Trois expériences comparables | Réalisées | Le script `scripts/tp04_experiences.ps1` a exécuté les trois valeurs dans un dépôt temporaire isolé. Les métriques sont dans `reports/dvc/tp04_experiences.csv` et `reports/dvc/tp04_experiences.md`; les trois quality gates ont accepté R² DH supérieur à 0,97. |

## Réponses au compte rendu

1. Supprimer un fichier du dossier ne retire pas les anciens objets du stockage Git. L’historique les garde jusqu’au nettoyage/expiration des objets inaccessibles.
2. Le fichier `.dvc` enregistre le chemin, la taille et l’empreinte; les octets sont dans le cache DVC et le remote configuré, pas dans le petit pointeur Git.
3. `git checkout` restaure le pointeur/version du dépôt, mais le contenu de travail peut rester à l’ancienne version. `dvc checkout` remet les données correspondant au commit sélectionné.
4. Si seul un paramètre d’entraînement change, la préparation garde les mêmes dépendances et sorties; DVC réutilise donc son cache et recommence seulement les étapes dépendantes de ce paramètre.
5. MLflow suit les exécutions, métriques et artefacts du modèle; DVC versionne les fichiers de données et rend les transformations rejouables. Ils se complètent.

## Remote partagé

Le remote partagé dépend du stockage choisi pour la remise. Une fois l’URL décidée, ne versionne jamais les clés :

```powershell
.\.venv\Scripts\dvc.exe remote add --default partage <URL_DVC_PARTAGEE>
.\.venv\Scripts\dvc.exe remote modify partage --local access_key_id <CLE>
.\.venv\Scripts\dvc.exe remote modify partage --local secret_access_key <SECRET>
.\.venv\Scripts\dvc.exe push
```

Après un clone de contrôle, configure l’accès au remote puis exécute `dvc pull`; compare l’empreinte du fichier restauré avec celle du pointeur `.dvc`.
