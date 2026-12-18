"""Rejoue la comparaison CV dans MLflow: un run auditable par algorithme."""
import json
from pathlib import Path
import sys
import os

import mlflow


def main():
    os.environ['MLFLOW_SUPPRESS_PRINTING_URL_TO_STDOUT'] = 'true'
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    data = json.loads(Path('reports/resultats/comparaison_cv.json').read_text(encoding='utf-8'))
    mlflow.set_tracking_uri('http://127.0.0.1:5000')
    mlflow.set_experiment('immo-tp01-comparaison-cv')
    runs = []
    for name, record in data.items():
        cv, test = record['cv'], record['test']
        with mlflow.start_run(run_name=name) as run:
            mlflow.log_params({
                'algorithme': name,
                'source': record.get('origine', 'comparison CV'),
                'jeu_donnees': 'immobilier_simule',
                'n_folds': 5,
            })
            mlflow.log_metrics({
                'cv_r2_dh': float(cv['r2_dh'][0]),
                'cv_r2_dh_std': float(cv['r2_dh'][1]),
                'cv_r2_log': float(cv['r2_log'][0]),
                'cv_mae_dh': float(cv['mae_dh'][0]),
                'cv_erreur_relative_mediane': float(cv['erreur_relative_mediane'][0]),
                'test_r2_dh': float(test['r2_dh']),
                'test_mae_dh': float(test['mae_dh']),
                'duree_fit_s': float(record.get('duree_fit_s', 0)),
            })
            mlflow.set_tag('evaluation', '5-fold CV; test set held out')
            mlflow.log_artifact('reports/resultats/comparaison_cv.json')
            runs.append({'algorithme': name, 'run_id': run.info.run_id})
    Path('reports/resultats/mlflow_runs.json').write_text(
        json.dumps(runs, indent=2), encoding='utf-8')
    print(f'{len(runs)} runs MLflow enregistrés dans immo-tp01-comparaison-cv')


if __name__ == '__main__':
    main()
