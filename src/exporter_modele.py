import json, os, joblib
from datetime import datetime, timezone
import mlflow
from mlflow import MlflowClient

mlflow.set_tracking_uri('http://127.0.0.1:5000')
c = MlflowClient()
v = c.get_model_version_by_alias('immo-prix', 'production')
r = c.get_run(v.run_id)
algo = r.data.params['algorithme']
m = joblib.load('models/model.pkl')
attendu = {'boosting': 'HistGradientBoostingRegressor', 'ridge': 'Pipeline'}[algo]
if type(m).__name__ != attendu:
    raise SystemExit('models/model.pkl n est pas le modele de production (' + algo
                     + ') : relancez python pipeline.py avec cet algorithme')
os.makedirs('models/prod', exist_ok=True)
joblib.dump(m, 'models/prod/model.pkl')
meta = {'version_registre': int(v.version), 'algorithme': algo,
        'r2_dh': r.data.metrics['r2_dh'],
        'marge_p80': r.data.metrics['marge_p80'],
        'erreur_relative_mediane': r.data.metrics['erreur_relative_mediane'],
        'exporte_le': datetime.now(timezone.utc).isoformat(timespec='seconds')}
json.dump(meta, open('models/prod/meta.json', 'w'), indent=2)
print('modele v' + v.version, '(' + algo + ') exporte', meta)
