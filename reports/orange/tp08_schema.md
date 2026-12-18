# TP08 — Schéma Orange Explain à construire sur le poste local

Orange est fourni ici sous forme de graphe à reproduire dans Canvas. Le module Orange Python est bloqué par Windows Application Control dans l'environnement de développement; le fichier `.ows` ne peut donc pas être généré ni certifié depuis ce poste.

## Graphe de widgets

```text
File (data/prepare/immobilier_orange.tab)
  ├──> Select Columns (cible: prix, méta: identifiants éventuels)
  │      └──> Test and Score (régression, 5 folds, graine 42)
  └──> Data Sampler (échantillon représentatif, graine 42)
         └──> Predictions <── Gradient Boosting (Learner)
                  └──> Explain Model <── Test and Score / modèle entraîné
```

Selon la version des extensions Orange installées, le widget d'explication peut s'appeler **Explain Model**, **Explain Predictions** ou ne pas être disponible. Dans ce cas, garder `Test and Score` pour l'évaluation globale et utiliser les explications SHAP/LIME déjà produites par `src/xai_complementaire.py`; ne pas prétendre que l'interface Orange a été exécutée.

## Réglages et preuves à capturer

- Dans `File`, vérifier que `prix` est numérique et défini comme cible continue.
- Dans `Test and Score`, sélectionner la validation croisée à 5 plis et comparer les apprenants de régression compatibles.
- Dans l'explication locale, choisir une ligne de l'échantillon et conserver le modèle utilisé ainsi que les variables affichées.
- Capturer le graphe complet, le tableau de scores et une explication locale. Inscrire la version d'Orange et des extensions.
- Les données sont simulées; les scores ne décrivent pas le marché immobilier observé.
