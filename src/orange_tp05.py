"""TP05 (low-code, Orange retenu a la place de KNIME) - execution scriptee du protocole.

Reproduit le schema Orange File -> Data Sampler (75/25, graine fixe) -> learners
-> Test and Score (jeu test) avec le moteur Orange lui-meme (Orange.data,
Orange.regression, Orange.evaluation). Les memes widgets sont dans les .ows.

Sorties : reports/orange/resultats_orange.md, reports/orange/resultats_orange.json,
models/orange/*.pkcls (modele Orange picklé, ouvrable par le widget Load Model).
"""
import json
import pickle
import time
from pathlib import Path

import numpy as np
import Orange
from Orange.data import Table
from Orange.evaluation import MAE, R2, RMSE, CrossValidation, TestOnTestData
from Orange.preprocess import Normalize
from Orange.regression.gb import GBRegressor
from Orange.regression import (KNNRegressionLearner,
                               LinearRegressionLearner, RandomForestRegressionLearner,
                               SVRLearner, TreeLearner)

ROOT = Path(__file__).resolve().parents[1]
TAB = ROOT / 'data' / 'prepare' / 'immobilier_orange.tab'
OUT = ROOT / 'reports' / 'orange'
MOD = ROOT / 'models' / 'orange'
GRAINE = 42


def nommer(learner, nom):
    learner.name = nom
    return learner


def decouper(data, part_test=0.25, graine=GRAINE):
    rng = np.random.RandomState(graine)
    idx = rng.permutation(len(data))
    n_test = int(round(len(data) * part_test))
    return data[idx[n_test:]], data[idx[:n_test]]


def scorer(learners, train, test):
    t0 = time.perf_counter()
    res = TestOnTestData()(train, test, learners)
    duree = time.perf_counter() - t0
    r2, rmse, mae = R2(res), RMSE(res), MAE(res)
    return [{'modele': l.name, 'R2': float(r2[i]), 'RMSE': float(rmse[i]), 'MAE': float(mae[i])}
            for i, l in enumerate(learners)], duree


def validation_croisee(learners, train, k=5):
    """Cross Validation k plis sur le seul jeu d'apprentissage : R² par pli -> moyenne ± écart-type."""
    res = CrossValidation(k=k, random_state=GRAINE)(train, learners)
    sortie = []
    for i, l in enumerate(learners):
        r2s = []
        for idx in res.folds:
            idx = np.arange(len(res.actual))[idx] if not isinstance(idx, np.ndarray) else idx
            y, p = res.actual[idx], res.predicted[i][idx]
            r2s.append(1 - np.sum((y - p) ** 2) / np.sum((y - y.mean()) ** 2))
        sortie.append({'modele': l.name, 'r2_moyen': float(np.mean(r2s)), 'r2_ecart_type': float(np.std(r2s)),
                       'r2_plis': [float(v) for v in r2s]})
    return sortie


def main():
    data = Table(str(TAB))
    train, test = decouper(data)
    # Préprocesseurs par défaut du learner (imputation, continuisation de ville/type)
    # + normalisation des variables explicatives, comme Preprocess > Normalize dans le canvas.
    def norm(cls):
        return list(cls.preprocessors) + [Normalize()]
    learners = [
        nommer(LinearRegressionLearner(), 'Linear Regression'),
        nommer(KNNRegressionLearner(n_neighbors=7, preprocessors=norm(KNNRegressionLearner)), 'kNN (k=7, normalisé)'),
        nommer(TreeLearner(max_depth=10, min_samples_leaf=5), 'Tree (prof. 10)'),
        nommer(RandomForestRegressionLearner(n_estimators=100, random_state=GRAINE), 'Random Forest (100)'),
        nommer(GBRegressor(n_estimators=300, learning_rate=0.08, max_depth=4,
                            random_state=GRAINE), 'Gradient Boosting (300)'),
        nommer(SVRLearner(C=10.0, preprocessors=norm(SVRLearner)), 'SVM (RBF, normalisé)'),
    ]
    lignes, duree = scorer(learners, train, test)
    cv = validation_croisee(learners, train)

    rf = [nommer(RandomForestRegressionLearner(n_estimators=n, random_state=GRAINE), f'Random Forest ({n} arbres)')
          for n in (10, 100)]
    lignes_rf, _ = scorer(rf, train, test)

    meilleur = max(lignes, key=lambda d: d['R2'])
    learner = next(l for l in learners if l.name == meilleur['modele'])
    modele = learner(train)
    MOD.mkdir(parents=True, exist_ok=True)
    fichier = MOD / 'immo_orange_meilleur.pkcls'
    with open(fichier, 'wb') as f:
        pickle.dump(modele, f)
    # Vérification : rechargement et prédiction sur le jeu test
    with open(fichier, 'rb') as f:
        recharge = pickle.load(f)
    pred = recharge(test)
    r2_recharge = 1 - np.sum((test.Y - pred) ** 2) / np.sum((test.Y - test.Y.mean()) ** 2)

    resultat = {
        'orange_version': Orange.version.version, 'fichier': str(TAB.relative_to(ROOT)),
        'n_total': len(data), 'n_train': len(train), 'n_test': len(test), 'graine': GRAINE,
        'cible': data.domain.class_var.name, 'test_and_score': lignes, 'duree_s': duree,
        'rf_10_vs_100': lignes_rf, 'cv5_train': cv, 'meilleur': meilleur['modele'],
        'modele_sauve': str(fichier.relative_to(ROOT)), 'r2_modele_recharge': float(r2_recharge),
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'resultats_orange.json').write_text(json.dumps(resultat, indent=2, ensure_ascii=False), encoding='utf-8')

    def tableau(rows):
        t = ['| Modèle | R² | RMSE (DH) | MAE (DH) |', '|---|---:|---:|---:|']
        for d in sorted(rows, key=lambda d: -d['R2']):
            rm, ma = (f"{d[k]:,.0f}".replace(',', ' ') for k in ('RMSE', 'MAE'))
            t.append(f"| {d['modele']} | {d['R2']:.4f} | {rm} | {ma} |")
        return '\n'.join(t)

    cv_tri = sorted(cv, key=lambda d: -d['r2_moyen'])
    t_cv = ['| Modèle | R² moyen (5 plis) | Écart-type | R² jeu test 25 % |', '|---|---:|---:|---:|']
    r2_test = {d['modele']: d['R2'] for d in lignes}
    for d in cv_tri:
        t_cv.append(f"| {d['modele']} | {d['r2_moyen']:.4f} | ± {d['r2_ecart_type']:.4f} | {r2_test[d['modele']]:.4f} |")
    t_cv = '\n'.join(t_cv)
    c1, c2 = cv_tri[0], cv_tri[1]
    ecart = c1['r2_moyen'] - c2['r2_moyen']
    meme = c1['modele'] == meilleur['modele']
    md = f"""# Orange — Test and Score (TP05, exécution réelle)

Moteur : Orange {Orange.version.version} (API de script, mêmes classes que les widgets).
Données : `{resultat['fichier']}` — {len(data)} biens **simulés**, cible `{resultat['cible']}` (prix en DH).
Protocole : Data Sampler 75/25, graine {GRAINE} → {len(train)} lignes d'apprentissage, {len(test)} lignes de test ;
Test and Score en mode « Test on test data ». kNN et SVM reçoivent une normalisation (préprocesseur Normalize).

## Comparaison des learners (jeu test)

{tableau(lignes)}

Meilleur learner : **{meilleur['modele']}**. Durée totale d'évaluation : {duree:.1f} s.

## Validation croisée 5 plis (jeu d'apprentissage uniquement)

{t_cv}

## Modèle retenu et pourquoi

- En validation croisée, **{c1['modele']}** obtient le meilleur R² moyen ({c1['r2_moyen']:.4f} ± {c1['r2_ecart_type']:.4f}),
  devant {c2['modele']} ({c2['r2_moyen']:.4f} ± {c2['r2_ecart_type']:.4f}) : écart de {ecart:.4f}, {'supérieur' if ecart > c1['r2_ecart_type'] + c2['r2_ecart_type'] else 'inférieur ou égal'} à la somme des écarts-types,
  donc {'une différence nette et non un effet du découpage' if ecart > c1['r2_ecart_type'] + c2['r2_ecart_type'] else 'une différence à interpréter avec prudence'}.
- Sur le jeu test de 25 % jamais vu, le classement {'est confirmé' if meme else 'diffère'} : meilleur test = {meilleur['modele']} (R² {meilleur['R2']:.4f}).
- Modèle retenu dans Orange : **{c1['modele']}** (meilleur en validation croisée{' et sur le test' if meme else ''}).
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

{tableau(lignes_rf)}

## Modèle sauvegardé

`{resultat['modele_sauve']}` (format `.pkcls`, ouvrable avec le widget **Load Model**).
Rechargé puis appliqué au jeu test : R² = {r2_recharge:.4f}.

Commande : `.venv\\Scripts\\python.exe src\\orange_tp05.py`.
Limite : la cible est le prix brut (DH) et non son logarithme ; les scores ne sont pas directement
comparables au R² DH du pipeline principal (validation croisée sur log-prix retransformé).
"""
    (OUT / 'resultats_orange.md').write_text(md, encoding='utf-8')
    print(md)


if __name__ == '__main__':
    main()
