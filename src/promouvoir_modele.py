"""Valide un modèle MLflow avant de l'affecter à staging (production opt-in)."""
import argparse
import json

import mlflow
import mlflow.pyfunc
import pandas as pd
import yaml
from mlflow import MlflowClient


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--version', required=True, type=int,
                        help='Version du modèle enregistré immo-prix')
    parser.add_argument('--production', action='store_true',
                        help='Promouvoir aussi production après vérification explicite')
    args = parser.parse_args()
    mlflow.set_tracking_uri('http://127.0.0.1:5000')
    client = MlflowClient()
    model_name = 'immo-prix'
    version = client.get_model_version(model_name, str(args.version))
    run = client.get_run(version.run_id)
    metrics = run.data.metrics
    threshold = float(yaml.safe_load(open('params.yaml', encoding='utf-8'))
                      ['validation']['seuil_r2_dh'])
    score = metrics.get('r2_dh')
    if score is None or score < threshold:
        raise SystemExit(f'Modèle rejeté : R² DH={score}, seuil={threshold}')

    # Charge l'artefact du candidat et vérifie qu'il accepte le contrat d'entrée.
    model = mlflow.pyfunc.load_model(version.source)
    frame = pd.read_csv('data/prepare/test.csv').drop(columns='log_prix').head(3)
    prediction = model.predict(frame)
    if len(prediction) != len(frame):
        raise SystemExit('La signature du candidat ne respecte pas le contrat de prédiction.')

    client.set_registered_model_alias(model_name, 'staging', str(args.version))
    if args.production:
        client.set_registered_model_alias(model_name, 'production', str(args.version))
    print(json.dumps({
        'modele': model_name, 'version': args.version,
        'r2_dh': score, 'seuil': threshold,
        'alias_staging': str(args.version),
        'alias_production_modifie': args.production,
        'signature_verifiee': True,
    }, indent=2))


if __name__ == '__main__':
    main()
