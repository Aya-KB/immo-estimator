"""Mesure la latence HTTP (médiane/P95) de modèles MLflow déployés."""
import argparse
import json
import statistics
import time
import urllib.error
import urllib.request
from pathlib import Path

import pandas as pd


def mesurer(url, payload, repetitions, warmup, timeout):
    body = json.dumps(payload).encode('utf-8')
    latences, erreurs = [], []
    for index in range(warmup + repetitions):
        request = urllib.request.Request(
            url, data=body, headers={'Content-Type': 'application/json'}, method='POST')
        start = time.perf_counter()
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                response.read()
                if response.status >= 400:
                    raise RuntimeError(f'HTTP {response.status}')
            elapsed = (time.perf_counter() - start) * 1000
            if index >= warmup:
                latences.append(elapsed)
        except (urllib.error.URLError, TimeoutError, RuntimeError) as exc:
            if index >= warmup:
                erreurs.append(str(exc))
    ordered = sorted(latences)
    p95 = ordered[min(len(ordered) - 1, int(.95 * len(ordered)))] if ordered else None
    return {
        'url': url, 'requêtes': repetitions, 'réussies': len(latences),
        'erreurs': len(erreurs),
        'latence_mediane_ms': round(statistics.median(latences), 2) if latences else None,
        'latence_p95_ms': round(p95, 2) if p95 is not None else None,
        'exemples_erreurs': erreurs[:3],
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--endpoint', action='append', required=True,
                        help='Nom=URL, ex. flaml=http://127.0.0.1:5001/invocations')
    parser.add_argument('--csv', default='data/prepare/test.csv')
    parser.add_argument('--n', type=int, default=30)
    parser.add_argument('--warmup', type=int, default=3)
    parser.add_argument('--timeout', type=float, default=5)
    parser.add_argument('--out', default='reports/automl/latence_http.json')
    args = parser.parse_args()
    if args.n < 1 or args.warmup < 0:
        parser.error('--n doit être positif; --warmup ne peut pas être négatif')

    frame = pd.read_csv(args.csv).drop(columns=['log_prix'], errors='ignore').head(args.n)
    payload = {'dataframe_split': {
        'columns': frame.columns.tolist(),
        'data': frame.astype(object).where(pd.notna(frame), None).values.tolist(),
    }}
    resultats = {}
    for value in args.endpoint:
        if '=' not in value:
            parser.error('--endpoint doit être écrit nom=URL')
        name, url = value.split('=', 1)
        resultats[name] = mesurer(url, payload, args.n, args.warmup, args.timeout)
    document = {
        'methode': 'HTTP POST dataframe_split compatible serving MLflow; échauffement exclu',
        'source_donnees': 'jeu immobilier simulé', 'resultats': resultats,
    }
    path = Path(args.out)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(document, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(document, indent=2, ensure_ascii=False))


if __name__ == '__main__':
    main()
