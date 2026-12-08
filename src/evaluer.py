import json, joblib, numpy as np, pandas as pd
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from sklearn.metrics import r2_score, mean_absolute_error

te = pd.read_csv('data/prepare/test.csv')
X, y = te.drop(columns='log_prix'), te['log_prix']
m = joblib.load('models/model.pkl')
p_dh, v_dh = np.exp(m.predict(X)), np.exp(y)
err = np.abs(p_dh - v_dh) / v_dh
mets = {'r2_dh': round(r2_score(v_dh, p_dh), 4),
        'r2_log': round(r2_score(y, m.predict(X)), 4),
        'mae_dh': round(mean_absolute_error(v_dh, p_dh), 0),
        'erreur_relative_mediane': round(float(np.median(err)), 4),
        'marge_p80': round(float(np.quantile(err, 0.8)), 4)}
json.dump(mets, open('reports/metrics.json', 'w'), indent=2)
plt.figure(figsize=(5, 5))
plt.scatter(v_dh / 1e6, p_dh / 1e6, s=8, alpha=0.5)
mx = max(v_dh.max(), p_dh.max()) / 1e6
plt.plot([0, mx], [0, mx], 'r--')
plt.xlabel('prix reel (M DH)'); plt.ylabel('prix estime (M DH)')
plt.savefig('reports/predictions.png', dpi=110, bbox_inches='tight')
print('evaluation :', mets)
