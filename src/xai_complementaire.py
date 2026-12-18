"""PDP/ICE, surrogate, explication locale et contrefactuel sur le modèle immobilier."""
import json
from pathlib import Path

import joblib
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.inspection import PartialDependenceDisplay
from sklearn.linear_model import Ridge
from sklearn.metrics import r2_score
from sklearn.model_selection import train_test_split
from sklearn.tree import DecisionTreeRegressor
from lime.lime_tabular import LimeTabularExplainer
from fairlearn.metrics import MetricFrame
from sklearn.metrics import mean_absolute_error

from commun import charger, construire, nettoyer


OUT = Path('reports/explainabilite')
OUT.mkdir(parents=True, exist_ok=True)
XAI_SEED = 42


def main():
    df = nettoyer(charger())
    X, y = construire(df)
    model = joblib.load('models/prod/model.pkl')
    pred = model.predict(X)

    # Courbe de dépendance moyenne et trajectoires ICE pour deux variables clés.
    features = [name for name in ('surface', 'score_quartier') if name in X.columns]
    fig, ax = plt.subplots(1, len(features), figsize=(6 * len(features), 4), squeeze=False)
    PartialDependenceDisplay.from_estimator(
        model, X.sample(min(500, len(X)), random_state=XAI_SEED), features,
        kind='both', subsample=40, random_state=XAI_SEED, ax=ax[0],
    )
    fig.suptitle('ImmoAI — dépendance partielle et courbes ICE (log-prix)')
    fig.tight_layout()
    fig.savefig(OUT / 'pdp_ice.png', dpi=140, bbox_inches='tight')
    plt.close(fig)

    # Surrogate global: arbre lisible qui approxime le modèle, pas la vérité terrain.
    xtr, xte = train_test_split(X, test_size=.25, random_state=XAI_SEED)
    surrogate = DecisionTreeRegressor(max_depth=4, min_samples_leaf=20,
                                      random_state=XAI_SEED).fit(xtr, model.predict(xtr))
    fidelity = float(r2_score(model.predict(xte), surrogate.predict(xte)))
    from sklearn.tree import export_text
    (OUT / 'surrogate_arbre.txt').write_text(
        export_text(surrogate, feature_names=list(X.columns)), encoding='utf-8')

    # LIME-like: régression locale pondérée sur des perturbations autour d'un bien réel.
    # La méthode est implémentée explicitement; elle n'est pas le package LIME officiel.
    row = X.iloc[[0]].copy()
    scale = X.std().replace(0, 1).fillna(1)
    rng = np.random.default_rng(XAI_SEED)
    explanations = []
    for seed in (42, 43, 44):
        local_rng = np.random.default_rng(seed)
        perturb = pd.DataFrame(
            local_rng.normal(size=(1200, X.shape[1])) * scale.to_numpy() * .22
            + row.to_numpy(), columns=X.columns)
        distance = np.sqrt((((perturb - row.iloc[0]) / scale) ** 2).mean(axis=1))
        weights = np.exp(-(distance ** 2) / .75 ** 2)
        local = Ridge(alpha=1.0).fit(perturb, model.predict(perturb), sample_weight=weights)
        explanations.append(pd.Series(local.coef_, index=X.columns, name=f'coef_seed_{seed}'))
    lime = pd.concat(explanations, axis=1)
    lime['poids_moyen'] = lime.iloc[:, :3].mean(axis=1)
    lime['ecart_type'] = lime.iloc[:, :3].std(axis=1)
    lime.reindex(lime['poids_moyen'].abs().sort_values(ascending=False).index).head(15).to_csv(
        OUT / 'explication_locale_stabilite.csv', index_label='variable')

    # Package LIME officiel, plusieurs graines pour examiner la stabilité des poids.
    def predire_lime(values):
        return model.predict(pd.DataFrame(values, columns=X.columns))
    lime_officiel = []
    for seed in (42, 43, 44):
        explainer = LimeTabularExplainer(
            X.to_numpy(), feature_names=list(X.columns), mode='regression',
            discretize_continuous=True, random_state=seed,
        )
        explanation = explainer.explain_instance(
            row.iloc[0].to_numpy(), predire_lime, num_features=15, num_samples=1000)
        lime_officiel.append(dict(explanation.as_list()))
    pd.DataFrame(lime_officiel, index=[42, 43, 44]).T.rename_axis('condition').to_csv(
        OUT / 'lime_stabilite.csv')

    # Fairlearn MetricFrame sur groupes ville/type, uniquement sur le split test.
    # Ces catégories ne sont pas des attributs protégés et ne permettent pas
    # de conclure à l'équité réglementaire.
    _, test_idx = train_test_split(np.arange(len(df)), test_size=.25,
                                   random_state=42)
    actual_test = np.exp(y.iloc[test_idx].to_numpy())
    predicted_test = np.exp(model.predict(X.iloc[test_idx]))
    groups = df.iloc[test_idx][['ville', 'type_bien']].reset_index(drop=True)
    frame = MetricFrame(
        metrics={'mae_dh': mean_absolute_error, 'r2_dh': r2_score},
        y_true=actual_test, y_pred=predicted_test,
        sensitive_features=groups,
    )
    frame.by_group.to_csv(OUT / 'fairlearn_groupes.csv')
    frame.difference().rename('ecart_max_min').to_csv(OUT / 'fairlearn_ecarts.csv')

    # Contrefactuel proche parmi les observations: scénario descriptif, pas recommandation.
    base_price = float(np.exp(model.predict(row)[0]))
    candidates = X.copy()
    candidates['prix_modele_dh'] = np.exp(model.predict(X))
    eligible = candidates[candidates['prix_modele_dh'] >= base_price * 1.10].copy()
    distance = np.sqrt((((eligible[X.columns] - row.iloc[0]) / scale) ** 2).mean(axis=1))
    if len(eligible):
        idx = distance.idxmin()
        comparison = pd.DataFrame([
            {'scenario': 'bien de référence', 'prix_modele_dh': base_price,
             **row.iloc[0].to_dict()},
            {'scenario': 'observation proche avec prédiction +10%',
             'prix_modele_dh': float(eligible.loc[idx, 'prix_modele_dh']),
             **eligible.loc[idx, X.columns].to_dict()},
        ])
        comparison.to_csv(OUT / 'contrefactuel_proche.csv', index=False)

    # Demonstration de fuite avec estimateur et split identiques des deux cotes.
    X_leak = X.copy()
    X_leak['FUITE_log_prix_cible'] = y.to_numpy()
    xtr_l, xte_l, ytr_l, yte_l = train_test_split(
        X_leak, y, test_size=.25, random_state=XAI_SEED)
    leaky = DecisionTreeRegressor(max_depth=2, random_state=XAI_SEED).fit(xtr_l, ytr_l)
    leak_score = float(r2_score(yte_l, leaky.predict(xte_l)))
    X_clean = X_leak.drop(columns=['FUITE_log_prix_cible'])
    xtr_c, xte_c, ytr_c, yte_c = train_test_split(
        X_clean, y, test_size=.25, random_state=XAI_SEED)
    clean = DecisionTreeRegressor(max_depth=2, random_state=XAI_SEED).fit(xtr_c, ytr_c)
    clean_score = float(r2_score(yte_c, clean.predict(xte_c)))
    (OUT / 'demonstration_fuite_cible.json').write_text(json.dumps({
        'avertissement': 'Experience volontairement invalide; ne jamais utiliser ce pipeline.',
        'methode': 'la cible log_prix est recopiee dans les variables explicatives',
        'estimateur': 'DecisionTreeRegressor(max_depth=2, random_state=42)',
        'split': 'train_test_split(test_size=0.25, random_state=42) identique avec/sans fuite',
        'r2_test_avec_fuite': leak_score,
        'r2_test_modele_sans_fuite': clean_score,
    }, indent=2), encoding='utf-8')
    (OUT / 'complement_xai.md').write_text(
        '# Compléments XAI\n\n'
        f'- PDP/ICE: `pdp_ice.png`, calculés en log-prix.\n'
        f'- Surrogate global: arbre de profondeur 4; fidélité R²={fidelity:.4f}; '
        'règles dans `surrogate_arbre.txt`.\n'
        '- Explication locale de type LIME implémentée par régression locale pondérée '
        'sur 3 graines (`explication_locale_stabilite.csv`) et package officiel '
        '`lime` sur 3 graines (`lime_stabilite.csv`).\n'
        '- Contrefactuel: observation proche parmi les biens du dataset simulé; '
        'ce n’est ni une intervention causale ni une recommandation.\n'
        '- `demonstration_fuite_cible.json` montre une expérience volontairement invalide.\n'
        '- Métriques Fairlearn `fairlearn_groupes.csv` et écarts '
        '`fairlearn_ecarts.csv`, par ville/type au test. Ces catégories ne sont pas '
        'des attributs protégés et ne permettent pas une certification d’équité.\n',
        encoding='utf-8')
    print(f'Compléments XAI écrits dans {OUT}; surrogate fidelity R2={fidelity:.4f}')


if __name__ == '__main__':
    main()
