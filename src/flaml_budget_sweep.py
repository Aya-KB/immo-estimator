"""Balaye les budgets TP05 de FLAML sur le split figé du projet."""
import json
import os
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from flaml import AutoML
from sklearn.metrics import mean_absolute_error, r2_score


def main():
    train = pd.read_csv('data/prepare/train.csv')
    test = pd.read_csv('data/prepare/test.csv')
    columns = [c for c in train if c != 'log_prix']
    X, y = train[columns], train['log_prix']
    Xt, yt = test[columns], test['log_prix']
    out = Path('reports/automl/flaml_budgets')
    out.mkdir(parents=True, exist_ok=True)
    Path('logs').mkdir(exist_ok=True)
    results = []
    for budget in (10, 60, 120):
        automl = AutoML()
        started = time.perf_counter()
        automl.fit(
            X_train=X, y_train=y, task='regression', metric='r2',
            eval_method='cv', n_splits=5, estimator_list=['rf', 'extra_tree'],
            time_budget=budget, n_jobs=2, seed=42,
            log_file_name=f'logs/flaml-{budget}s.log',
        )
        elapsed = time.perf_counter() - started
        pred = np.exp(automl.predict(Xt))
        actual = np.exp(yt)
        record = {
            'budget_seconde': budget, 'duree_reelle_s': round(elapsed, 2),
            'estimateur': str(automl.best_estimator),
            'meilleur_r2_cv_log': float(1 - automl.best_loss),
            'r2_test_dh': float(r2_score(actual, pred)),
            'mae_test_dh': float(mean_absolute_error(actual, pred)),
            'erreur_relative_mediane': float(np.median(np.abs(pred - actual) / actual)),
            'source': 'jeu immobilier simulé; split de test conservé hors sélection',
        }
        results.append(record)
        joblib.dump(automl.model, out / f'modele_{budget}s.pkl')
        print(json.dumps(record, ensure_ascii=False))
    (out / 'resultats.json').write_text(
        json.dumps(results, indent=2, ensure_ascii=False), encoding='utf-8')
    pd.DataFrame(results).to_csv(out / 'resultats.csv', index=False)
    pd.DataFrame(results).to_markdown(out / 'README.md', index=False, floatfmt='.4f')


if __name__ == '__main__':
    main()
