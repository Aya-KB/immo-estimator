# TP04bis — Correspondance Git ↔ DVC

| Commande Git | Équivalent DVC | Remarque |
|---|---|---|
| `git init` | `dvc init` | DVC exige un dépôt Git existant |
| `git config` | `dvc config` (`.dvc/config`) | configuration commitée avec le code |
| `git status` | `dvc status` | quelles données ou étapes ont changé |
| `git add` | `dvc add` | crée le pointeur `.dvc` et l'ajoute au `.gitignore` |
| `git commit` | délégué à Git | Git enregistre le pointeur `.dvc` et `dvc.lock` : il n'y a pas de « dvc commit » au sens Git |
| `git log` | délégué à Git | l'historique des données est celui des pointeurs |
| `git diff` | `dvc diff`, `dvc metrics diff`, `dvc params diff` | compare des fichiers entiers, jamais des lignes |
| `git restore` | `dvc checkout <fichier>` | refuse d'écraser une donnée non enregistrée sans `--force` |
| `git switch v1` | `git switch v1` puis `dvc checkout` | toujours par paire |
| `git revert` | `git revert` puis `dvc checkout` | annule le commit du pointeur |
| `git tag` | délégué à Git | DVC utilise les tags Git (v1, v2, v3 du projet) |
| `git switch -c` / `git merge` | `dvc exp run`, `dvc exp apply`, `dvc exp branch` | essais sans polluer l'historique |
| `git remote add` | `dvc remote add` | stockage des octets (ici `../.dvc_remote`) |
| `git push` | `dvc push` | Git pousse le pointeur, DVC le contenu |
| `git clone` | délégué à Git, puis `dvc pull` | un clone n'apporte jamais les données |
| `git fetch` | `dvc fetch` | télécharge dans le cache sans toucher l'espace de travail |
| `git pull` | `dvc pull` (= fetch + checkout) | |
| `git rm` / `git mv` | `dvc remove` / `dvc move` | met à jour le pointeur et le `.gitignore` |

Preuves : `historique.txt` (atelier : tag, avance rapide, conflit résolu, revert, clone, pull),
`atelier.bundle` (dépôt complet, vérifié par `git bundle verify`), `historique_projet.txt`
(historique du projet ImmoAI avec les tags v1, v2, v3).
