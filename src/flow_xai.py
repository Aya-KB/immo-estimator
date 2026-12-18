"""TP08 - Garde-fou d'explicabilite orchestre par Prefect.

Importance par permutation (scoring r2 sur le log-prix, jeu test) puis deux regles :
  1. aucune variable hors de la liste autorisee (schema de l'API / signature MLflow) ;
  2. la part de la 1re variable dans l'importance totale ne depasse pas `seuil_part`.
Un modele qui viole une regle fait echouer le flow (etat Failed).

    python src/flow_xai.py      # modele de production + modele "tricheur" -> rapport
"""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from prefect import flow, task
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.inspection import permutation_importance

ROOT = Path(__file__).resolve().parents[1]
TEST = ROOT / 'data' / 'prepare' / 'test.csv'
TRAIN = ROOT / 'data' / 'prepare' / 'train.csv'
OUT = ROOT / 'reports' / 'explainabilite'
GRAINE = 42


def variables_autorisees():
    cols = pd.read_csv(TRAIN, nrows=0).columns
    return [c for c in cols if c != 'log_prix']


def ajouter_fuite(df, graine):
    """Colonne de fuite : prix observe 'verifie' = prix reel x bruit 0,97-1,03 (connu seulement apres la vente)."""
    rng = np.random.default_rng(graine)
    df = df.copy()
    df['prix_verifie'] = np.exp(df['log_prix']) * rng.uniform(0.97, 1.03, len(df))
    return df


@task(name='Charger modèle et jeu test')
def charger(modele, avec_fuite):
    te = pd.read_csv(TEST)
    if avec_fuite:
        te = ajouter_fuite(te, GRAINE + 1)
    X, y = te.drop(columns='log_prix'), te['log_prix']
    if modele == 'production':
        m = joblib.load(ROOT / 'models' / 'prod' / 'model.pkl')
    else:  # modele tricheur entraine avec la colonne de fuite
        tr = ajouter_fuite(pd.read_csv(TRAIN), GRAINE)
        m = HistGradientBoostingRegressor(random_state=GRAINE, max_iter=300, learning_rate=0.08, max_depth=6)
        m.fit(tr.drop(columns='log_prix'), tr['log_prix'])
    return m, X, y


@task(name='Importance par permutation (R² log-prix)')
def importance(m, X, y):
    r = permutation_importance(m, X, y, scoring='r2', n_repeats=10, random_state=GRAINE, n_jobs=1)
    imp = pd.DataFrame({'variable': X.columns, 'importance_moy': r.importances_mean,
                        'importance_std': r.importances_std}).sort_values('importance_moy', ascending=False)
    positives = imp['importance_moy'].clip(lower=0)
    imp['part'] = positives / positives.sum()
    r2 = float(m.score(X, y))
    return imp.reset_index(drop=True), r2


@task(name='Garde-fou 1 : variables autorisées')
def garde_fou_variables(imp):
    interdites = sorted(set(imp['variable']) - set(variables_autorisees()))
    return {'regle': 'variables autorisées', 'ok': not interdites, 'detail': interdites}


@task(name='Garde-fou 2 : dominance de la 1re variable')
def garde_fou_dominance(imp, seuil_part):
    top = imp.iloc[0]
    return {'regle': f'part de la 1re variable <= {seuil_part}', 'ok': bool(top['part'] <= seuil_part),
            'detail': f"{top['variable']} = {top['part']:.3f}"}


@flow(name='ImmoAI-TP08-garde-fou-XAI', log_prints=True)
def flow_xai(modele: str = 'production', avec_fuite: bool = False, seuil_part: float = 0.6):
    m, X, y = charger(modele, avec_fuite)
    imp, r2 = importance(m, X, y)
    g1 = garde_fou_variables(imp)
    g2 = garde_fou_dominance(imp, seuil_part)
    bilan = {'modele': modele, 'r2_log_test': r2, 'seuil_part': seuil_part, 'garde_fous': [g1, g2],
             'top5': imp.head(5)[['variable', 'importance_moy', 'part']].round(4).to_dict('records')}
    print(json.dumps(bilan, ensure_ascii=False, indent=1))
    imp.to_csv(OUT / f'garde_fou_importance_{modele}.csv', index=False)
    echecs = [g['regle'] + ' (' + str(g['detail']) + ')' for g in (g1, g2) if not g['ok']]
    if echecs:
        raise ValueError(f"Modèle '{modele}' refusé par le garde-fou XAI : " + ' ; '.join(echecs))
    return bilan


def executer(**kw):
    etat = flow_xai(return_state=True, **kw)
    return etat


if __name__ == '__main__':
    seuil = float(sys.argv[1]) if len(sys.argv) > 1 else 0.6
    OUT.mkdir(parents=True, exist_ok=True)
    resultats = []
    for nom, fuite in (('production', False), ('tricheur', True)):
        etat = executer(modele=nom, avec_fuite=fuite, seuil_part=seuil)
        imp = pd.read_csv(OUT / f'garde_fou_importance_{nom}.csv')
        resultats.append((nom, etat.name, etat.message, imp))
        print(nom, '->', etat.name, etat.message)
    lignes = [f'# Garde-fou d\'explicabilité (TP08) — exécution du {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC', '',
              'Flow Prefect `ImmoAI-TP08-garde-fou-XAI` (`src/flow_xai.py`). Importance par permutation '
              '(scikit-learn, scoring R² sur le log-prix, 10 répétitions, graine 42) sur le jeu test (500 biens simulés).',
              f'Règle 1 : aucune variable hors des 25 colonnes du schéma API. Règle 2 : part de la 1re variable ≤ {seuil}.', '']
    for nom, etat, msg, imp in resultats:
        lignes += [f'## Modèle {nom} — état Prefect : **{etat}**', '', f'Message : {msg}', '',
                   '| Rang | Variable | Importance (baisse de R²) | Part |', '|---:|---|---:|---:|']
        for i, r in imp.head(5).iterrows():
            lignes.append(f"| {i + 1} | {r['variable']} | {r['importance_moy']:.4f} | {r['part']:.3f} |")
        lignes.append('')
    (OUT / f'garde_fou_xai_seuil_{seuil}.md').write_text('\n'.join(lignes), encoding='utf-8')
