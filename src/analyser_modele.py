"""Rapports XAI et erreurs par groupe, hors interface utilisateur."""
import json
import os
import sys

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import shap
import yaml
from sklearn.inspection import permutation_importance
from sklearn.model_selection import KFold
from sklearn.metrics import mean_absolute_error, r2_score

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import charger, construire, nettoyer
from modeles import fabriquer


OUT = 'reports/explainabilite'
os.makedirs(OUT, exist_ok=True)
df = nettoyer(charger())
X, y = construire(df)
modele = joblib.load('models/prod/model.pkl')
meta = json.load(open('models/prod/meta.json', encoding='utf-8'))

# OOF : chaque observation est prédite par un modèle qui ne l'a pas vue.
oof = np.zeros(len(df), dtype=float)
folds = KFold(n_splits=5, shuffle=True, random_state=42)
permutations = []
for train, test in folds.split(X):
    m = fabriquer('boosting_monotone').fit(X.iloc[train], y.iloc[train])
    oof[test] = m.predict(X.iloc[test])
    pi = permutation_importance(m, X.iloc[test], y.iloc[test],
                                scoring='r2', n_repeats=3, random_state=42)
    permutations.append(pi.importances_mean)

imp = pd.DataFrame({
    'variable': X.columns,
    'importance_r2_moyenne': np.mean(permutations, axis=0),
    'importance_r2_ecart_type': np.std(permutations, axis=0),
}).sort_values('importance_r2_moyenne', ascending=False)
imp.to_csv(f'{OUT}/importance_permutation.csv', index=False)

# SHAP global approché sur un sous-échantillon pour limiter le coût CPU.
rng = np.random.default_rng(42)
background = X.sample(min(60, len(X)), random_state=42)
expliquer = X.sample(min(40, len(X)), random_state=17)
explicateur = shap.Explainer(modele.predict, background)
shap_values = explicateur(expliquer, max_evals=2 * X.shape[1] + 1)
plt.figure()
shap.plots.bar(shap_values, max_display=15, show=False)
plt.tight_layout()
plt.savefig(f'{OUT}/shap_global.png', dpi=130, bbox_inches='tight')
plt.close()
plt.figure()
shap.plots.beeswarm(shap_values, max_display=15, show=False)
plt.tight_layout()
plt.savefig(f'{OUT}/shap_beeswarm.png', dpi=130, bbox_inches='tight')
plt.close()

# Analyse descriptive des erreurs out-of-fold, sans attribut sensible disponible.
prix = np.exp(y.to_numpy())
pred = np.exp(oof)
erreur = np.abs(pred - prix)
erreur_pct = erreur / prix
groupes = []
for champ in ('ville', 'type_bien'):
    for valeur, indices in df.groupby(champ).groups.items():
        pos = np.asarray(list(indices), dtype=int)
        if len(pos) >= 15:
            groupes.append({
                'groupe': champ,
                'valeur': valeur,
                'n': len(pos),
                'mae_dh_oof': float(mean_absolute_error(prix[pos], pred[pos])),
                'erreur_relative_mediane_oof': float(np.median(erreur_pct[pos])),
                'r2_dh_oof': float(r2_score(prix[pos], pred[pos])) if len(pos) > 1 else None,
            })
pd.DataFrame(groupes).to_csv(f'{OUT}/erreurs_groupes.csv', index=False)

cv = json.load(open('reports/resultats/comparaison_cv.json', encoding='utf-8'))['boosting_monotone']['cv']
top = imp.head(10)
with open(f'{OUT}/fiche_modele.md', 'w', encoding='utf-8') as f:
    f.write(f'''# Fiche modèle — ImmoAI Maroc

## Identification

- Registre MLflow : `immo-prix` v{meta['version_registre']}
- Algorithme : boosting monotone (Histogram Gradient Boosting, TP8)
- Entraînement final : {meta['lignes_entrainement']} lignes nettoyées
- Source : données immobilières **simulées**; pas de transactions observées
- Variables d'entrée : {X.shape[1]}

## Évaluation

Validation croisée à 5 plis avant entraînement final : R² DH moyen {cv['r2_dh'][0]:.4f} (écart-type {cv['r2_dh'][1]:.4f}), MAE {cv['mae_dh'][0]:,.0f} DH, erreur relative médiane {100*cv['erreur_relative_mediane'][0]:.1f} %.

Ces résultats mesurent l'ajustement à des données simulées. Ils ne valident pas les prix du marché marocain et ne prédisent pas une vente réelle.

## Interprétabilité

SHAP global approché calculé sur {len(expliquer)} lignes expliquées, avec {len(background)} lignes de référence. Les contributions sont en log-prix. Importance par permutation calculée sur des plis de validation; les 10 premières variables figurent dans `importance_permutation.csv`.

{top[['variable','importance_r2_moyenne']].to_markdown(index=False, floatfmt='.5f')}

## Limites et équité

Les erreurs hors pli sont ventilées par ville et type de bien dans `erreurs_groupes.csv`. Cette ventilation décrit des écarts de performance sur des catégories immobilières; elle ne constitue pas une analyse d'équité sur des attributs protégés, absents du jeu de données. Les estimations restent indicatives et ne garantissent ni prix de vente, ni rentabilité, ni valorisation.
''')

print(f"Rapports écrits dans {OUT}; OOF R2 DH={r2_score(prix, pred):.4f}; "
      f"MAE={mean_absolute_error(prix, pred):.0f} DH")
