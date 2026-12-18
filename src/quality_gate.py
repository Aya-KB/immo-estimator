"""Bloque le pipeline si le candidat ne respecte pas le seuil configuré."""
import argparse
import json
from pathlib import Path

import yaml


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--metrics', default='reports/dvc/metrics.json')
    parser.add_argument('--out', default='reports/dvc/quality_gate.json')
    args = parser.parse_args()

    metrics = json.loads(Path(args.metrics).read_text(encoding='utf-8'))
    params = yaml.safe_load(Path('params.yaml').read_text(encoding='utf-8'))
    seuil = float(params['validation']['seuil_r2_dh'])
    valeur = float(metrics['r2_dh'])
    resultat = {
        'statut': 'accepte' if valeur >= seuil else 'rejete',
        'r2_dh': valeur,
        'seuil_r2_dh': seuil,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(resultat, indent=2), encoding='utf-8')
    print(json.dumps(resultat))
    if valeur < seuil:
        raise SystemExit(f"Quality gate refuse le modele: R2={valeur:.4f} < seuil={seuil:.4f}")


if __name__ == '__main__':
    main()
