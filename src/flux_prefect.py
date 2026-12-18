"""Orchestre les scripts du pipeline MLOps avec Prefect (TP07)."""
import json
import os
import subprocess
from pathlib import Path

import yaml
from prefect import flow, task

ROOT = Path(__file__).resolve().parents[1]
PYTHON = ROOT / '.venv' / 'Scripts' / 'python.exe'
OUT = ROOT / 'reports' / 'prefect'


def lancer(script, *args):
    subprocess.run([str(PYTHON), str(ROOT / 'src' / script), *args],
                   cwd=ROOT, check=True)


@task(name='Préparer les données', retries=1, retry_delay_seconds=3)
def preparer():
    lancer('preparer.py')
    return str(ROOT / 'data' / 'prepare' / 'train.csv')


@task(name='Entraîner le modèle', retries=1, retry_delay_seconds=3)
def entrainer(train_csv):
    if not Path(train_csv).is_file():
        raise FileNotFoundError(train_csv)
    lancer('entrainer.py')
    return str(ROOT / 'models' / 'model.pkl')


@task(name='Évaluer le candidat', retries=1, retry_delay_seconds=3)
def evaluer(model_file):
    if not Path(model_file).is_file():
        raise FileNotFoundError(model_file)
    OUT.mkdir(parents=True, exist_ok=True)
    lancer('evaluer.py', '--out-dir', str(OUT))
    return str(OUT / 'metrics.json')


@task(name='Valider le seuil qualité')
def valider(metrics_file):
    metrics = json.loads(Path(metrics_file).read_text(encoding='utf-8'))
    params = yaml.safe_load((ROOT / 'params.yaml').read_text(encoding='utf-8'))
    seuil = float(params['validation']['seuil_r2_dh'])
    if metrics['r2_dh'] < seuil:
        raise ValueError(f"Candidat refusé : R² DH {metrics['r2_dh']} < seuil {seuil}")
    return {'statut': 'accepté', 'seuil_r2_dh': seuil, **metrics}


@flow(name='ImmoAI-Maroc-TP07', log_prints=True)
def pipeline_prefect():
    donnees = preparer()
    modele = entrainer(donnees)
    metrics = evaluer(modele)
    resultat = valider(metrics)
    print('Candidat évalué par Prefect :', resultat)
    return resultat


if __name__ == '__main__':
    pipeline_prefect()
