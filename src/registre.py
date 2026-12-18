"""Démontre la promotion staging et garantit le retour à la production initiale."""
import mlflow
import numpy as np
import pandas as pd
from mlflow import MlflowClient

mlflow.set_tracking_uri('http://127.0.0.1:5000')
client = MlflowClient()
nom = 'immo-prix'
production = client.get_model_version_by_alias(nom, 'production')
staging = client.get_model_version_by_alias(nom, 'staging')
X = pd.read_csv('data/prepare/test.csv').drop(columns='log_prix').head(1)


def prediction_production():
    modele = mlflow.pyfunc.load_model(f'models:/{nom}@production')
    return round(float(np.exp(modele.predict(X)[0])))


print('production v', production.version, '->', prediction_production(), 'DH')
try:
    client.set_registered_model_alias(nom, 'production', staging.version)
    print('promotion   v', client.get_model_version_by_alias(nom, 'production').version,
          '->', prediction_production(), 'DH')
finally:
    # La production revient à l'alias capturé, même si l'appel de démonstration échoue.
    client.set_registered_model_alias(nom, 'production', production.version)
print('retour      v', client.get_model_version_by_alias(nom, 'production').version,
      '->', prediction_production(), 'DH')
