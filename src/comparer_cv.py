import sys, json, time
sys.path.insert(0, 'src')
import numpy as np, yaml, mlflow
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from sklearn.model_selection import KFold, train_test_split
from commun import charger, nettoyer, construire
from modeles import NOMS, ORIGINE, fabriquer, metriques

P = yaml.safe_load(open('params.yaml'))['preparation']
X, y = construire(nettoyer(charger()))
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=P['test_size'], random_state=P['random_state'])
mlflow.set_tracking_uri('http://127.0.0.1:5000')
mlflow.set_experiment('immo-comparaison-cv')
res, preds = {}, {}


def milliers(x):
    return f'{x:,.0f}'.replace(',', ' ')


for nom in NOMS:
    plis = []
    for a, b in KFold(5, shuffle=True, random_state=42).split(Xtr):
        m = fabriquer(nom).fit(Xtr.iloc[a], ytr.iloc[a])
        plis.append(metriques(ytr.iloc[b], m.predict(Xtr.iloc[b])))
    t0 = time.time()
    m = fabriquer(nom).fit(Xtr, ytr)
    duree = time.time() - t0
    preds[nom] = m.predict(Xte)
    test = metriques(yte, preds[nom])
    cv = {k: (float(np.mean([f[k] for f in plis])), float(np.std([f[k] for f in plis])))
          for k in plis[0]}
    res[nom] = {'cv': cv, 'test': test, 'duree_fit_s': round(duree, 2), 'origine': ORIGINE[nom]}
    with mlflow.start_run(run_name=nom):
        mlflow.log_params({'algorithme': nom, 'origine_tp': ORIGINE[nom], 'cv_plis': 5,
                           'nb_variables': X.shape[1], 'lignes_train': len(Xtr),
                           'lignes_test': len(Xte)})
        mlflow.log_metrics({'cv_r2_dh_moy': cv['r2_dh'][0], 'cv_r2_dh_ecart': cv['r2_dh'][1],
                            'cv_mae_dh_moy': cv['mae_dh'][0],
                            'cv_err_med_moy': cv['erreur_relative_mediane'][0],
                            'test_r2_dh': test['r2_dh'], 'test_r2_log': test['r2_log'],
                            'test_mae_dh': test['mae_dh'],
                            'test_err_med': test['erreur_relative_mediane'],
                            'test_marge_p80': test['marge_p80'], 'duree_fit_s': duree})
        mlflow.set_tags({'jeu_de_donnees': 'immobilier_simule v1', 'source': 'simule'})
    print(f"{NOMS[nom]:22s} CV R2 {cv['r2_dh'][0]:.4f} +/- {cv['r2_dh'][1]:.4f} | "
          f"test R2 {test['r2_dh']:.4f} | MAE {milliers(test['mae_dh'])} DH", flush=True)

json.dump(res, open('reports/resultats/comparaison_cv.json', 'w'), indent=2)
ordre = sorted(res, key=lambda n: -res[n]['cv']['r2_dh'][0])

L = ['| Modele | Origine | CV R2 DH (moy +/- ecart) | Test R2 DH | Test MAE (DH) | Err. mediane | Fit (s) |',
     '|---|---|---|---|---|---|---|']
for n in ordre:
    r = res[n]
    L.append(f"| {NOMS[n]} | {r['origine']} | {r['cv']['r2_dh'][0]:.4f} +/- {r['cv']['r2_dh'][1]:.4f} | "
             f"{r['test']['r2_dh']:.4f} | {milliers(r['test']['mae_dh'])} | "
             f"{100 * r['test']['erreur_relative_mediane']:.1f} % | {r['duree_fit_s']} |")
open('reports/resultats/comparaison_cv.md', 'w').write('\n'.join(L) + '\n')
print('\nCLASSEMENT (validation croisee) :')
print('\n'.join(L))

fig, ax = plt.subplots(1, 2, figsize=(15, 5.5))
ax[0].bar([NOMS[n] for n in ordre], [res[n]['cv']['r2_dh'][0] for n in ordre],
          yerr=[res[n]['cv']['r2_dh'][1] for n in ordre], color='#d4a84b', capsize=4)
ax[0].set_ylim(0.7, 1); ax[0].set_title('R2 en DH, validation croisee (5 plis)')
ax[1].bar([NOMS[n] for n in ordre], [res[n]['test']['mae_dh'] / 1000 for n in ordre], color='#3b82f6')
ax[1].set_title('Erreur absolue moyenne, jeu de test (milliers de DH)')
for a in ax:
    a.tick_params(axis='x', rotation=40)
    for t in a.get_xticklabels():
        t.set_ha('right')
plt.tight_layout(); plt.savefig('reports/figures/comparaison_cv.png', dpi=110)

n = len(ordre)
cols = 4
lignes = (n + cols - 1) // cols
fig, ax = plt.subplots(lignes, cols, figsize=(4 * cols, 3.8 * lignes))
v = np.exp(yte) / 1e6
for a, nom in zip(ax.ravel(), ordre):
    p = np.exp(preds[nom]) / 1e6
    a.scatter(v, p, s=5, alpha=0.5)
    mx = max(v.max(), p.max())
    a.plot([0, mx], [0, mx], 'r--')
    a.set_title(NOMS[nom], fontsize=10)
    a.set_xlabel('reel (M DH)', fontsize=8); a.set_ylabel('estime (M DH)', fontsize=8)
for a in ax.ravel()[n:]:
    a.axis('off')
plt.tight_layout(); plt.savefig('reports/figures/predictions_modeles.png', dpi=100)
print('\nfigures : comparaison_cv.png, predictions_modeles.png | tableau : comparaison_cv.md')
