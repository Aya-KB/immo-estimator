"""Journalise les résultats et artefacts comparatifs FLAML/H2O dans MLflow."""
import json
import os
import sys

import mlflow


def main():
    if hasattr(sys.stdout, 'reconfigure'):
        sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    os.environ['MLFLOW_SUPPRESS_PRINTING_URL_TO_STDOUT'] = 'true'
    results = json.load(open('reports/automl/comparaison_flaml_h2o.json', encoding='utf-8'))
    mlflow.set_tracking_uri('http://127.0.0.1:5000')
    mlflow.set_experiment('immo-tp5-tp6-automl')
    for framework in ('flaml', 'h2o'):
        row = results[framework]
        with mlflow.start_run(run_name=f'{framework}-automl-comparaison'):
            mlflow.log_params({
                'framework': framework,
                'algorithme': row.get('estimateur_retenu', row.get('modele_retenu', 'unknown')),
                'duree_s': row['duree_s'],
                'jeu_donnees': 'immobilier_simule',
                'modeles_entraines': row.get('modeles_entraines', 0),
            })
            for metric in ('r2_dh', 'r2_log', 'mae_dh', 'erreur_relative_mediane', 'marge_p80'):
                if row.get(metric) is not None:
                    mlflow.log_metric(metric, float(row[metric]))
            mlflow.set_tag('role', 'comparaison_tp5_tp6_hors_production')
            mlflow.log_artifact(row['artefact_modele'])
            mlflow.log_artifact('reports/automl/comparaison_flaml_h2o.json')
    print('Runs et artefacts FLAML/H2O enregistrés dans MLflow.')


if __name__ == '__main__':
    main()
