# AutoML (TP5, TP6) comparé au modèle de référence

Règle de présentation : **on ne compare pas FLAML et H2O entre eux**. Ce sont deux outils
de nature différente (bibliothèque Python légère contre plateforme Java avec serveur). Chacun est
confronté séparément au **modèle de référence** du projet, sur le **même découpage**
(1 500 lignes d'apprentissage, 500 lignes de test, `random_state=42`) et les mêmes métriques.

Référence : boosting à contraintes de monotonie (réglé à la main, pipeline DVC),
R² DH test **0,9711**, MAE **161 262 DH**, erreur médiane **9,7 %** (`reports/dvc/metrics.json`).

## FLAML (TP5) face à la référence

| Critère | Référence | FLAML (60 s, `rf`) | Écart |
|---|---:|---:|---:|
| R² DH test | 0,9711 | 0,9126 | −5,9 points |
| MAE (DH) | 161 262 | 252 348 | +56 % |
| Erreur relative médiane | 9,7 % | 14,1 % | +4,4 points |
| Taille du modèle | ≈ 0,9 Mo | 3,3 Mo | — |
| Latence HTTP médiane | — | 92 ms | — |

Lecture : FLAML automatise la recherche mais, avec un budget de 60 s et les familles autorisées, il
reste nettement sous la référence. Augmenter le budget (10 s → 120 s,
`reports/automl/flaml_budgets/`) n'apporte qu'un gain marginal : c'est le rendement décroissant du TP5.

## H2O AutoML (TP6) face à la référence

| Critère | Référence | H2O (GBM_2, 8 modèles) | Écart |
|---|---:|---:|---:|
| R² DH test | 0,9711 | 0,9669 | −0,4 point |
| MAE (DH) | 161 262 | 170 816 | +6 % |
| Erreur relative médiane | 9,7 % | 9,7 % | ≈ 0 |
| Latence HTTP médiane | — | 470 ms | — |
| Dépendances en production | Python | Python + Java 17 + serveur H2O | — |

Lecture : H2O approche la référence en qualité, mais le service dépend d'un serveur Java.
Une panne de ce serveur rend le modèle indisponible (panne simulée,
`reports/automl/latence_http_indisponibilite.json`), et le format binaire est lié à la version d'H2O.

## Décision

Aucun des deux AutoML ne dépasse la référence. On garde donc en production le boosting monotone :
c'est le meilleur sur le test, il est léger, sans dépendance Java, et ses contraintes de monotonie
(surface +, âge −, équipements +) le rendent explicable au client. L'AutoML a servi
d'**étalon** pour vérifier que le réglage manuel n'était pas sous-optimal.
