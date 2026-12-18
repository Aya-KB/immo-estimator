"""Entraine le candidat retenu sur toutes les lignes nettoyees et le versionne."""
import json
import os
import sys
import subprocess

import joblib
import mlflow
import mlflow.sklearn
from mlflow.models import infer_signature
import numpy as np
import pandas as pd
import yaml
from mlflow import MlflowClient
from sklearn.ensemble import HistGradientBoostingRegressor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from commun import charger, construire, nettoyer


PARAMS = yaml.safe_load(open('params.yaml', encoding='utf-8'))
CONFIG = PARAMS['entrainement']
ALGORITHME = CONFIG['algorithme']
if ALGORITHME != 'boosting_monotone':
    raise SystemExit('Le candidat final attendu est boosting_monotone.')

DONNEES = nettoyer(charger())
X, y = construire(DONNEES)
OPTIONS = dict(CONFIG['boosting_monotone'])
MONOTONIE = OPTIONS.pop('monotonie')
MODELE = HistGradientBoostingRegressor(
    random_state=PARAMS['preparation']['random_state'],
    monotonic_cst=MONOTONIE,
    **OPTIONS,
).fit(X, y)

os.makedirs('models/final', exist_ok=True)
joblib.dump(MODELE, 'models/final/model.pkl')

with open('reports/resultats/comparaison_cv.json', encoding='utf-8') as f:
    COMPARAISON = json.load(f)[ALGORITHME]
CV = COMPARAISON['cv']
METRIQUES = {
    'r2_dh': float(CV['r2_dh'][0]),
    'r2_log': float(CV['r2_log'][0]),
    'mae_dh': float(CV['mae_dh'][0]),
    'erreur_relative_mediane': float(CV['erreur_relative_mediane'][0]),
    'marge_p80': float(CV['marge_p80'][0]),
}
SEUIL = float(PARAMS['validation']['seuil_r2_dh'])
if METRIQUES['r2_dh'] < SEUIL:
    raise SystemExit(f"Quality gate: candidat refusé, R² DH {METRIQUES['r2_dh']:.4f} < {SEUIL:.4f}")

mlflow.set_tracking_uri('http://127.0.0.1:5000')
mlflow.set_experiment('immo-finalisation')
with mlflow.start_run(run_name='boosting-monotone-2000-lignes') as run:
    commit = subprocess.run(['git', 'rev-parse', 'HEAD'], check=True,
                            capture_output=True, text=True).stdout.strip()
    dirty = bool(subprocess.run(['git', 'status', '--porcelain'], check=True,
                                capture_output=True, text=True).stdout.strip())
    mlflow.log_params({
        'algorithme': ALGORITHME,
        'lignes_entrainement': len(DONNEES),
        'nb_variables': X.shape[1],
        'validation': 'CV 5 plis sur split train/test fixe',
        'random_state': PARAMS['preparation']['random_state'],
        **{k: v for k, v in OPTIONS.items()},
        'monotonic_cst': json.dumps(MONOTONIE, sort_keys=True),
    })
    mlflow.log_metrics({
        **METRIQUES,
        'cv_r2_dh_ecart_type': float(CV['r2_dh'][1]),
        'cv_marge_p80_ecart_type': float(CV['marge_p80'][1]),
    })
    mlflow.set_tags({
        'jeu_de_donnees': 'immobilier_simule v1',
        'source': 'simulee',
        'entrainement_final': '2000_lignes',
        'metriques': 'validation_croisee_5_plis_avant_entrainement_final',
        'git_commit': commit,
        'working_tree_dirty': str(dirty).lower(),
    })
    mlflow.log_artifact('reports/resultats/comparaison_cv.json')
    mlflow.log_artifact('params.yaml')
    for artefact in ('reports/explainabilite/importance_permutation.csv',
                     'reports/explainabilite/fiche_modele.md'):
        if os.path.isfile(artefact):
            mlflow.log_artifact(artefact, artifact_path='evaluation')
    mlflow.sklearn.log_model(
        MODELE,
        name='model',
        signature=infer_signature(X.head(20), MODELE.predict(X.head(20))),
        input_example=X.head(3),
        skops_trusted_types=[
            'sklearn.ensemble._hist_gradient_boosting.predictor.TreePredictor',
        ],
        registered_model_name='immo-prix',
    )
    client = MlflowClient()
    versions = client.search_model_versions("name='immo-prix'")
    version = max(
        (v for v in versions if v.run_id == run.info.run_id),
        key=lambda v: int(v.version),
    )
    client.set_registered_model_alias('immo-prix', 'staging', str(version.version))

META = {
    'version_registre': int(version.version),
    'algorithme': ALGORITHME,
    **METRIQUES,
    'lignes_entrainement': len(DONNEES),
    'methode_evaluation': 'validation croisee 5 plis, calcul pre-entrainement final',
    'run_id': run.info.run_id,
}
with open('models/final/meta.json', 'w', encoding='utf-8') as f:
    json.dump(META, f, indent=2, ensure_ascii=False)

print(f"Candidat immo-prix v{version.version} : {len(DONNEES)} lignes, "
      f"CV R2 DH={METRIQUES['r2_dh']:.4f}, MAE={METRIQUES['mae_dh']:.0f} DH")
print('Artefacts candidats : models/final/model.pkl et models/final/meta.json')
