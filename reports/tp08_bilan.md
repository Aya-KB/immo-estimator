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
| Garde-fou XAI (Prefect) | Exécuté | `src/flow_xai.py`, `explainabilite/garde_fou_xai.md` : permutation (R² log-prix, test). Seuil 0,6 : production refusée (surface 0,802) ; règle ajustée à 0,9 avec justification → production **Completed**, modèle tricheur (`prix_verifie`) **Failed** sur les deux garde-fous (variable non autorisée, part 1,000). |
| Orange Explain | Workflow fourni, extension installée | Orange3-Explain 0.6.11 installé ; `reports/orange/tp08_explain.ows` (Explain Model, Feature Importance, ICE, Explain Prediction) relu sans erreur. Captures à faire dans l'interface. |

Les explications concernent le modèle entraîné sur données simulées et ne prouvent ni causalité ni exactitude des prix réels.

## Garde-fou d'explicabilité (résultats réels, 18/12/2026)

| Flow run | Modèle | Seuil part | 1re variable (part) | Variables non autorisées | État |
|---|---|---:|---|---|---|
| `auburn-lion` | production v9 | 0,6 | surface (0,802) | aucune | Failed |
| `outstanding-chupacabra` | tricheur | 0,6 | prix_verifie (1,000) | prix_verifie | Failed |
| `lumpy-myna` | production v9 | 0,9 | surface (0,802) | aucune | **Completed** |
| `macho-mussel` | tricheur | 0,9 | prix_verifie (1,000) | prix_verifie | **Failed** |

La surface domine légitimement (prix simulé = surface × prix/m²) ; le seuil 0,9 garde une marge au-dessus du modèle sain et sous le tricheur.

## Rejouer

```powershell
.\.venv\Scripts\python.exe src\xai_complementaire.py
.\.venv\Scripts\python.exe src\flow_xai.py 0.9     # ou 0.6
```

Pour l'interface Orange, ouvrir `reports/orange/tp08_explain.ows` (voir `reports/orange/tp08_schema.md`) et conserver les captures locales.

## Étape 13 — H2O AutoML expliqué

`src/h2o_xai.py` → `reports/explainabilite/h2o_xai.md` et `h2o_shap.png`. Contributions SHAP natives d’H2O (log-prix) : BiasTerm + contributions = prédiction (14,1317 = 14,1317, soit 1 371 839 DH pour le bien témoin). Variable dominante : surface (56 % de l’importance H2O), comme en Python et dans Orange.
