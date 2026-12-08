import mlflow, numpy as np, pandas as pd
from mlflow import MlflowClient
mlflow.set_tracking_uri('http://127.0.0.1:5000')
c = MlflowClient()
NOM = 'immo-prix'

versions = c.search_model_versions("name='immo-prix'")
for v in sorted(versions, key=lambda v: int(v.version)):
    r = c.get_run(v.run_id)
    print('version', v.version, '| algo', r.data.params.get('algorithme'),
          '| R2 DH', r.data.metrics.get('r2_dh'))

best = max(versions, key=lambda v: (c.get_run(v.run_id).data.metrics['r2_dh'], int(v.version)))
autre = [v for v in versions if c.get_run(v.run_id).data.params.get('algorithme') != 'boosting']
autre = autre[-1] if autre else [v for v in versions if v.version != best.version][-1]
c.set_registered_model_alias(NOM, 'production', best.version)
c.set_registered_model_alias(NOM, 'staging', autre.version)
c.update_model_version(NOM, best.version, description='meilleur R2 sur le jeu de test')

X = pd.read_csv('data/prepare/test.csv').drop(columns='log_prix').head(1)
def servi():
    m = mlflow.pyfunc.load_model(f'models:/{NOM}@production')   # ce code ne change JAMAIS
    return round(float(np.exp(m.predict(X))[0]))

print('production v', c.get_model_version_by_alias(NOM, 'production').version, '->', servi(), 'DH')
c.set_registered_model_alias(NOM, 'production', autre.version)    # promotion
print('promotion   v', c.get_model_version_by_alias(NOM, 'production').version, '->', servi(), 'DH')
c.set_registered_model_alias(NOM, 'production', best.version)     # retour arriere
print('retour      v', c.get_model_version_by_alias(NOM, 'production').version, '->', servi(), 'DH')
