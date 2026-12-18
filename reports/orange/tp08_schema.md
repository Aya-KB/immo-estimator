# TP08 — Schéma Orange Explain à construire sur le poste local

Mise à jour du 18/12/2026 : Orange 3.41 et Orange3-Explain 0.6.11 fonctionnent dans `.venv`. Le workflow prêt à ouvrir est `reports/orange/tp08_explain.ows` (File → Data Sampler → Gradient Boosting → Explain Model, Feature Importance, ICE, Explain Prediction), généré par `src/generer_workflows_orange_tp05_tp08.py` et relu sans erreur. Le schéma ci-dessous reste la référence de construction manuelle.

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
