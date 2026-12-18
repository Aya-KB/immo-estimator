# TP08 — Techniques XAI

## Vérification des livrables

| Technique | État | Preuve |
|---|---|---|
| Importance globale | Présente | SHAP global/beeswarm et permutation dans `reports/explainabilite/`. |
| Dépendances et explication locale | Présentes | PDP/ICE, LIME officiel et expérience locale répétée sur plusieurs graines. |
| Surrogate | Présent | Arbre exporté et fidélité indiquée dans `complement_xai.md`. |
| Contrefactuel | Présent, descriptif | Observation simulée proche avec prix prédit différent; ce n'est pas une intervention causale. |
| Fuite de cible | Corrigée et régénérée | `demonstration_fuite_cible.json`: le même `DecisionTreeRegressor(max_depth=2)` et le même split test sont utilisés avec et sans la colonne cible. R² fuite 0,8917; sans fuite 0,7322. |
| Écarts de groupes | Présents avec réserve | Fairlearn par ville/type; ces variables ne sont pas des attributs protégés et ne constituent pas une certification d'équité. |
| Orange Explain | Schéma fourni | `reports/orange/tp08_schema.md`; dépend des widgets/extension Orange disponibles sur le PC. |

Les explications concernent le modèle entraîné sur données simulées et ne prouvent ni causalité ni exactitude des prix réels.

## Rejouer

```powershell
.\.venv\Scripts\python.exe src\xai_complementaire.py
```

Pour l'interface Orange, suivre `reports/orange/tp08_schema.md` et conserver les captures locales.
