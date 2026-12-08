import joblib, numpy as np, pandas as pd, shap
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
m = joblib.load('models/model.pkl')
tr = pd.read_csv('data/prepare/train.csv').drop(columns='log_prix')
te = pd.read_csv('data/prepare/test.csv').drop(columns='log_prix')
ex = shap.Explainer(m.predict, tr.sample(100, random_state=0))
e = ex(te.head(1))
print('prix estime :', round(float(np.exp(m.predict(te.head(1)))[0])), 'DH')
for nom, c in sorted(zip(te.columns, e.values[0]), key=lambda t: -abs(t[1]))[:6]:
    print(f'{nom:22s} {c:+.3f}  (x{np.exp(c):.2f} sur le prix)')
shap.plots.waterfall(e[0], show=False)
plt.tight_layout(); plt.savefig('reports/shap_bien.png', dpi=110)
print('graphique ecrit : reports/shap_bien.png')
