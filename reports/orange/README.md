# Orange — ImmoAI Maroc (outil low-code retenu, KNIME écarté)

Orange 3.41.0 + Orange3-Explain 0.6.11 installés dans `.venv`. Données : `data/prepare/immobilier_orange.tab`
(2000 biens **simulés**, cible continue `prix` en DH, `ville` et `type_bien` catégorielles).

## Fichiers

| Fichier | Contenu |
|---|---|
| `resultats_orange.md` / `.json` | **Résultats réels** : 6 learners, Test and Score sur test 25 %, validation croisée 5 plis, RF 10 vs 100, modèle retenu et justification |
| `tp05_comparaison_6_learners.ows` | File → Data Sampler 75 % → Linear Regression, kNN (+Normalize), Tree, Random Forest, Gradient Boosting, SVM (+Normalize) → Test and Score (Test on test data) ; Gradient Boosting → Save Model |
| `tp08_explain.ows` | File → Data Sampler → Gradient Boosting → Explain Model (SHAP), Feature Importance (permutation), ICE, Explain Prediction |
| `comparaison_modeles_tp05.ows`, `comparaison_gradient_boosting.ows` | Workflows précédents (validation croisée 5 plis) |
| `../../models/orange/immo_orange_meilleur.pkcls` | Gradient Boosting Orange entraîné (widget **Load Model**) |

Résumé (jeu test 25 %) : Gradient Boosting R² 0,9635 ; Random Forest 0,9312 ; Linear Regression 0,8971 ; kNN 0,8904 ; Tree 0,8882 ; SVM −0,0818.
Random Forest 10 arbres 0,9209 contre 100 arbres 0,9312.

## Exécution

```powershell
.\.venv\Scripts\python.exe src\orange_tp05.py                        # protocole complet + modèle .pkcls
.\.venv\Scripts\python.exe src\generer_workflows_orange_tp05_tp08.py  # régénère les .ows TP5/TP8
.\.venv\Scripts\python.exe -m Orange.canvas                           # interface graphique
```

Dans l'interface : ouvrir le `.ows`, double-cliquer **Test and Score** pour lire R², RMSE, MAE, puis faire les captures.
Les `.ows` contiennent un chemin absolu vers le `.tab` : relancer le générateur si le projet est déplacé.
Le Data Sampler de l'interface utilise sa propre graine : les scores affichés peuvent différer légèrement du script.
Les réglages du widget Preprocess (Normalize) et de certains learners sont à vérifier à l'ouverture.

Toutes les lignes sont simulées : les scores comparent des modèles sur un jeu artificiel, pas sur le marché réel.
