import sys, time
sys.path.insert(0, 'src')
import numpy as np, mlflow
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LinearRegression, Ridge
from sklearn.tree import DecisionTreeRegressor
from sklearn.ensemble import RandomForestRegressor, HistGradientBoostingRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.metrics import r2_score, mean_absolute_error
from commun import charger, nettoyer, construire

mlflow.set_tracking_uri('http://127.0.0.1:5000')
mlflow.set_experiment('immo-exploration')

df = nettoyer(charger())
X, y = construire(df)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=0.25, random_state=42)

MODELES = {
    'regression_lineaire': make_pipeline(StandardScaler(), LinearRegression()),
    'ridge': make_pipeline(StandardScaler(), Ridge(alpha=1.0)),
    'arbre': DecisionTreeRegressor(max_depth=10, random_state=42),
    'foret': RandomForestRegressor(n_estimators=200, max_depth=14, random_state=42),
    'boosting': HistGradientBoostingRegressor(random_state=42),
    'reseau_neurones': make_pipeline(StandardScaler(),
                                     MLPRegressor(hidden_layer_sizes=(64, 32), max_iter=800, random_state=42)),
}

for nom, m in MODELES.items():
    with mlflow.start_run(run_name=nom):
        t0 = time.time()
        m.fit(Xtr, ytr)
        duree = time.time() - t0
        p_log = m.predict(Xte)
        p_dh, v_dh = np.exp(p_log), np.exp(yte)
        r2_log = r2_score(yte, p_log)
        r2_dh = r2_score(v_dh, p_dh)
        mae_dh = mean_absolute_error(v_dh, p_dh)
        err_rel = float(np.median(np.abs(p_dh - v_dh) / v_dh))
        mlflow.log_params({'algorithme': nom, 'nb_variables': X.shape[1],
                           'cible': 'log_prix', 'test_size': 0.25, 'random_state': 42})
        mlflow.log_metrics({'r2_log': r2_log, 'r2_dh': r2_dh, 'mae_dh': mae_dh,
                            'erreur_relative_mediane': err_rel, 'duree_s': duree})
        mlflow.set_tags({'jeu_de_donnees': 'immobilier_simule v1', 'source': 'simule'})
        print(f'{nom:20s} R2(log)={r2_log:.4f}  R2(DH)={r2_dh:.4f}  '
              f'MAE={mae_dh:,.0f} DH  err.rel.med={err_rel:.1%}  {duree:.1f}s')
