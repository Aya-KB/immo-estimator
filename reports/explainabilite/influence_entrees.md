# Comment les entrées influencent l'estimation

Sources : importance par permutation sur le jeu de test (`importance_permutation.csv`) et modèle de production `models/prod/model.pkl`. Figure : `influence_entrees.png`.

## 1. Poids global de chaque entrée

| Entrée | Part de l'importance |
|---|---:|
| Surface | 82.1 % |
| Ville | 9.7 % |
| Type de bien | 2.7 % |
| Âge | 2.6 % |
| Indice de quartier | 2.4 % |
| Équipements | 0.4 % |
| Chambres | 0.1 % |
| Étage | 0.1 % |

## 2. Effet d'un changement sur un bien type (1 305 344 DH)

Appartement à Casablanca, 95 m², 3 chambres, 10 ans, indice de quartier 7, 3e étage, avec parking.

| Changement | Variation de l'estimation |
|---|---:|
| Âge 10 → 30 ans | -15.1 % |
| Quartier 7 → 4 | -13.7 % |
| Marrakech au lieu de Casablanca | -12.7 % |
| Sans parking | -4.3 % |
| Étage 3 → 8 | +1.0 % |
| Rabat au lieu de Casablanca | +4.2 % |
| Ajout d'une piscine | +12.3 % |
| Surface 95 → 120 m² | +32.1 % |

## Lecture pour la décision

- La **surface** porte à elle seule 82 % de l'importance : c'est la première information à vérifier lors d'une visite, car une erreur de saisie déplace fortement le repère.
- **Ville, âge et indice de quartier** viennent ensuite : à surface égale, ils expliquent l'essentiel des écarts.
- **Global et local diffèrent** : les équipements pèsent peu au global parce qu'ils sont rares dans les données, mais pour un bien donné une piscine ou un parking déplace nettement le repère (tableau 2). L'étage et le nombre de chambres restent secondaires.
- Les contraintes de monotonie garantissent un sens cohérent : plus de surface ne baisse pas le prix (hors creux local documenté), un bien plus ancien ne le monte pas.
- Ces effets décrivent le modèle entraîné sur des **données simulées**, pas le marché réel.
