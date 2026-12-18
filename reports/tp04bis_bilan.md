# TP04bis — Atelier Git et correspondances DVC

## Vérification

| Contenu demandé | État |
|---|---|
| Dépôt existant et commits antérieurs | Présents dans l’historique Git du projet. |
| `add`, `commit`, `diff`, `restore`, `revert` | Commandes réutilisées dans le projet; `scripts/tp04bis_git_lab.ps1` les démontre dans un dépôt temporaire séparé. |
| Tag, branche, fast-forward, fusion avec conflit | Préparés dans le script isolé; il faut l’exécuter pour produire les sorties du poste. |
| Remote, push, clone, fetch, pull | Préparés avec un remote bare local temporaire dans le script. |
| `historique.txt`, `atelier.bundle`, table Git/DVC | Générés dans `reports/tp04bis` quand le script est lancé. |
| Commit/tag de remise du projet | À décider après revue du worktree : de nombreux fichiers étaient modifiés avant cette passe. Aucun commit de remise n’a été créé automatiquement. |

Le script travaille dans un dossier temporaire unique et ne modifie pas l’historique de ce dépôt. Il conserve son dossier temporaire afin que les commandes et le remote puissent être inspectés.

## Lancer sous Windows PowerShell

```powershell
.\scripts\tp04bis_git_lab.ps1
```

Pour choisir un autre dossier de livrables, passe un chemin en second argument :

```powershell
.\scripts\tp04bis_git_lab.ps1 -DossierSortie 'C:\immo\immo-estimator\reports\tp04bis'
```
