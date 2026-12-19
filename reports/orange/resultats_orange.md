# Orange — Test and Score (TP05, exécution réelle)

Moteur : Orange 3.41.0 (API de script, mêmes classes que les widgets).
Données : `data\prepare\immobilier_orange.tab` — 2000 biens **simulés**, cible `prix` (prix en DH).
Protocole : Data Sampler 75/25, graine 42 → 1500 lignes d'apprentissage, 500 lignes de test ;
Test and Score en mode « Test on test data ». kNN et SVM reçoivent une normalisation (préprocesseur Normalize).

## Comparaison des learners (jeu test)

| Modèle | R² | RMSE (DH) | MAE (DH) |
|---|---:|---:|---:|
| Gradient Boosting (300) | 0.9635 | 303 909 | 177 025 |
| Random Forest (100) | 0.9312 | 417 247 | 235 871 |
| Linear Regression | 0.8971 | 510 313 | 307 086 |
| kNN (k=7, normalisé) | 0.8904 | 526 721 | 335 923 |
| Tree (prof. 10) | 0.8882 | 531 925 | 296 513 |
| SVM (RBF, normalisé) | -0.0818 | 1 654 631 | 921 649 |

Meilleur learner : **Gradient Boosting (300)**. Durée totale d'évaluation : 10.2 s.

## Validation croisée 5 plis (jeu d'apprentissage uniquement)

| Modèle | R² moyen (5 plis) | Écart-type | R² jeu test 25 % |
|---|---:|---:|---:|
| Gradient Boosting (300) | 0.9526 | ± 0.0095 | 0.9635 |
| Random Forest (100) | 0.9321 | ± 0.0151 | 0.9312 |
| Linear Regression | 0.8839 | ± 0.0165 | 0.8971 |
| Tree (prof. 10) | 0.8730 | ± 0.0452 | 0.8882 |
| kNN (k=7, normalisé) | 0.8646 | ± 0.0164 | 0.8904 |
| SVM (RBF, normalisé) | -0.0979 | ± 0.0341 | -0.0818 |

## Modèle retenu et pourquoi

- En validation croisée, **Gradient Boosting (300)** obtient le meilleur R² moyen (0.9526 ± 0.0095),
  devant Random Forest (100) (0.9321 ± 0.0151) : écart de 0.0205, inférieur ou égal à la somme des écarts-types,
  donc une différence à interpréter avec prudence.
- Sur le jeu test de 25 % jamais vu, le classement est confirmé : meilleur test = Gradient Boosting (300) (R² 0.9635).
- Modèle retenu dans Orange : **Gradient Boosting (300)** (meilleur en validation croisée et sur le test).
- Cohérence avec la production : le modèle déployé est un **boosting de gradient monotone**
  (HistGradientBoosting scikit-learn, R² DH test 0,9711 sur log-prix retransformé). Orange, outil low-code indépendant,
  désigne la même famille (boosting d'arbres) comme la meilleure : le choix de production est confirmé par un second outil.
  Les R² ne sont pas comparables au chiffre près (cible brute en DH ici, contraintes de monotonie en production).
- Écartés : la régression linéaire et l'arbre seul (biais trop fort), kNN (sensible à l'échelle, moins précis),
  SVM RBF (R² faible : la cible en DH n'est pas normalisée, ce qui pénalise SVR — limite connue, non optimisée ici).

## Découpage : pourquoi ne pas évaluer sur tout le jeu, puis pourquoi réentraîner sur les 2000 lignes

Évaluer un modèle sur les lignes qui ont servi à l'entraîner mesure sa mémoire, pas sa capacité à estimer un bien nouveau :
une forêt ou un boosting peuvent presque recopier les prix vus (R² proche de 1) et masquer le surapprentissage.
On sépare donc 25 % des biens (500) jamais vus pendant l'apprentissage et la sélection, et on compare les learners
par validation croisée sur les 75 % restants ; le jeu test ne sert qu'à confirmer le choix final.
Une fois le modèle choisi et son erreur estimée honnêtement, le modèle de production est réentraîné sur
les 2000 lignes : plus de données = meilleur modèle, et l'estimation d'erreur déjà obtenue reste la mesure de référence
(c'est la méthode du pipeline principal : `validation_croisee_5_plis_avant_entrainement_final`).

## Random Forest : 10 arbres vs 100 arbres

| Modèle | R² | RMSE (DH) | MAE (DH) |
|---|---:|---:|---:|
| Random Forest (100 arbres) | 0.9312 | 417 247 | 235 871 |
| Random Forest (10 arbres) | 0.9209 | 447 447 | 253 955 |

## Modèle sauvegardé

`models\orange\immo_orange_meilleur.pkcls` (format `.pkcls`, ouvrable avec le widget **Load Model**).
Rechargé puis appliqué au jeu test : R² = 0.9635.

Commande : `.venv\Scripts\python.exe src\orange_tp05.py`.
Limite : la cible est le prix brut (DH) et non son logarithme ; les scores ne sont pas directement
comparables au R² DH du pipeline principal (validation croisée sur log-prix retransformé).
