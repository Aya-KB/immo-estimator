# TP05 - AutoML et low-code

## Etat des livrables

- Comparaison de reference: `reports/resultats/comparaison_cv.md` (11 modeles, validation croisee).
- Recherche FLAML: `src/flaml_budget_sweep.py` et resultats dans `reports/automl/flaml_budgets/`.
- Low-code : **Orange retenu, KNIME ecarte.** Un seul outil low-code est utilise. Orange 3.41 est installe dans `.venv`
  et s'execute sur ce poste (le blocage Windows Application Control signale plus tot ne concerne plus le module Orange) ;
  il partage l'environnement Python du projet (memes donnees, meme graine), alors que KNIME demandait une installation
  et une configuration separees. L'ancien schema KNIME (`reports/knime/`) est conserve pour memoire mais n'est plus un livrable.

## Orange : protocole execute (resultats reels)

Script : `src/orange_tp05.py` (API Python d'Orange = memes classes que les widgets). Detail : `reports/orange/resultats_orange.md`.
Donnees `data/prepare/immobilier_orange.tab` (2000 biens simules, cible `prix` en DH), Data Sampler 75/25 graine 42
(1500 apprentissage / 500 test), validation croisee 5 plis sur l'apprentissage + Test and Score sur le test.

| Learner Orange | R2 CV 5 plis (moy. ± e.-t.) | R2 test 25 % | RMSE test (DH) | MAE test (DH) |
|---|---:|---:|---:|---:|
| Gradient Boosting (300 arbres) | 0.9526 ± 0.0095 | 0.9635 | 303 909 | 177 025 |
| Random Forest (100 arbres) | 0.9321 ± 0.0151 | 0.9312 | 417 247 | 235 871 |
| Linear Regression | 0.8839 ± 0.0165 | 0.8971 | 510 313 | 307 086 |
| Tree (profondeur 10) | 0.8730 ± 0.0452 | 0.8882 | 531 925 | 296 513 |
| kNN (k=7, normalise) | 0.8646 ± 0.0164 | 0.8904 | 526 721 | 335 923 |
| SVM (RBF, normalise) | -0.0979 ± 0.0341 | -0.0818 | 1 654 631 | 921 649 |

Random Forest 10 vs 100 arbres (test) : R2 0.9209 contre 0.9312 (RMSE 447 447 contre 417 247 DH).

Choix : Gradient Boosting, meilleur en CV et sur le test ; c'est la meme famille que le modele de production
(boosting monotone, R2 DH test 0,9711). Modele Orange sauve : `models/orange/immo_orange_meilleur.pkcls`
(recharge et reapplique au test : R2 0.9635). Le SVM est mauvais car la cible en DH n'est pas normalisee (limite connue).

FLAML et H2O ne sont pas compares entre eux : chacun est compare au modele de reference du projet.

## Workflows Orange Canvas

- `reports/orange/tp05_comparaison_6_learners.ows` : File -> Data Sampler 75 % -> 6 learners (Normalize pour kNN/SVM) -> Test and Score (Test on test data) + Save Model.
- `reports/orange/comparaison_modeles_tp05.ows`, `comparaison_gradient_boosting.ows` : versions precedentes (validation croisee).
- Tous les `.ows` sont relus sans erreur par `orangecanvas.scheme.readwrite`. Les captures d'ecran se font dans l'interface Orange.
  Le Data Sampler du canvas utilise sa propre graine interne : les chiffres de l'interface peuvent differer legerement de ceux du script.

## Relancer

```powershell
.\.venv\Scripts\python.exe src\orange_tp05.py
.\.venv\Scripts\python.exe src\generer_workflows_orange_tp05_tp08.py
```
