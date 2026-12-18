import yaml, joblib, pandas as pd
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import Ridge
from sklearn.ensemble import HistGradientBoostingRegressor

P = yaml.safe_load(open('params.yaml'))['entrainement']
tr = pd.read_csv('data/prepare/train.csv')
X, y = tr.drop(columns='log_prix'), tr['log_prix']
nom = P['algorithme']
if nom == 'boosting':
    m = HistGradientBoostingRegressor(random_state=42, **P['boosting'])
elif nom == 'boosting_monotone':
    regles = P['boosting_monotone'].pop('monotonie')
    m = HistGradientBoostingRegressor(random_state=42,
                                      monotonic_cst=regles,
                                      **P['boosting_monotone'])
elif nom == 'ridge':
    m = make_pipeline(StandardScaler(), Ridge(**P['ridge']))
else:
    raise SystemExit('algorithme inconnu : ' + nom)
m.fit(X, y)
joblib.dump(m, 'models/model.pkl')
print('entrainement :', nom, '-> models/model.pkl')
