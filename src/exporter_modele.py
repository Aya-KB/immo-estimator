import json, os, joblib
from datetime import datetime, timezone
import mlflow
import mlflow.sklearn
from mlflow import MlflowClient

mlflow.set_tracking_uri('http://127.0.0.1:5000')
c = MlflowClient()
alias = os.getenv('IMMO_MODEL_ALIAS', 'production')
v = c.get_model_version_by_alias('immo-prix', alias)
r = c.get_run(v.run_id)
algo = r.data.params['algorithme']
m = mlflow.sklearn.load_model('models:/immo-prix@' + alias)
attendu = {'boosting': 'HistGradientBoostingRegressor',
           'boosting_monotone': 'HistGradientBoostingRegressor',
           'ridge': 'Pipeline'}[algo]
if type(m).__name__ != attendu:
    raise SystemExit('type du modele du registre incoherent avec ' + algo)
os.makedirs('models/prod', exist_ok=True)
joblib.dump(m, 'models/prod/model.pkl')
meta = {'version_registre': int(v.version), 'algorithme': algo,
        'r2_dh': r.data.metrics.get('r2_dh'),
        'marge_p80': r.data.metrics.get('marge_p80'),
        'erreur_relative_mediane': r.data.metrics.get('erreur_relative_mediane'),
        'lignes_entrainement': int(r.data.params.get('lignes_entrainement', 0)),
        'methode_evaluation': r.data.tags.get('metriques', 'evaluation non renseignee'),
        'exporte_le': datetime.now(timezone.utc).isoformat(timespec='seconds')}
json.dump(meta, open('models/prod/meta.json', 'w'), indent=2)
print('modele v' + v.version, '(' + algo + ') exporte', meta)
