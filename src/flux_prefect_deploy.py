"""TP07 - Deploiement planifie du flow Prefect ImmoAI (work pool process).

Le flow d'origine (src/flux_prefect.py) prepare, entraine, evalue puis applique
la regle de qualite lue dans params.yaml (validation.seuil_r2_dh).
Ce module ajoute un flow parametrable qui REUTILISE ces taches :

- ``seuil_r2_dh`` : si fourni, remplace le seuil de params.yaml POUR CE RUN
  uniquement (params.yaml n'est jamais modifie). Sert a demontrer qu'un
  candidat est refuse par la regle de qualite (etat Failed).

Deploiement (serveur Prefect deja demarre, PREFECT_API_URL positionne) :

    prefect work-pool create pool-immo --type process
    python src/flux_prefect_deploy.py          # cree le deploiement planifie
    prefect worker start --pool pool-immo
    prefect deployment run "ImmoAI-Maroc-TP07-deploye/immo-hebdo"
"""
import json
import sys
from pathlib import Path

import yaml
from prefect import flow, task

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.flux_prefect import entrainer, evaluer, preparer  # noqa: E402


@task(name='Valider le seuil qualité (paramétrable)')
def valider_seuil(metrics_file, seuil_r2_dh=None):
    metrics = json.loads(Path(metrics_file).read_text(encoding='utf-8'))
    params = yaml.safe_load((ROOT / 'params.yaml').read_text(encoding='utf-8'))
    seuil_params = float(params['validation']['seuil_r2_dh'])
    seuil = seuil_params if seuil_r2_dh is None else float(seuil_r2_dh)
    origine = 'params.yaml' if seuil_r2_dh is None else 'paramètre du run'
    print(f"R² DH candidat = {metrics['r2_dh']:.4f} ; seuil = {seuil} ({origine})")
    if metrics['r2_dh'] < seuil:
        raise ValueError(
            f"Candidat refusé par la règle qualité : R² DH {metrics['r2_dh']:.4f} < seuil {seuil} ({origine})")
    return {'statut': 'accepté', 'seuil_r2_dh': seuil, 'origine_seuil': origine, **metrics}


@flow(name='ImmoAI-Maroc-TP07-deploye', log_prints=True)
def pipeline_deploye(seuil_r2_dh: float | None = None):
    donnees = preparer()
    modele = entrainer(donnees)
    metrics = evaluer(modele)
    resultat = valider_seuil(metrics, seuil_r2_dh)
    print('Candidat évalué par Prefect (déploiement) :', resultat)
    return resultat


if __name__ == '__main__':
    pipeline_deploye.from_source(
        source=str(ROOT),
        entrypoint='src/flux_prefect_deploy.py:pipeline_deploye',
    ).deploy(
        name='immo-hebdo',
        work_pool_name='pool-immo',
        cron='0 6 * * 1',
        tags=['tp07', 'immoai'],
        description='Pipeline ImmoAI hebdomadaire (lundi 06:00) avec règle qualité R² DH.',
        job_variables={'working_dir': str(ROOT),
                       'env': {'PYTHONUTF8': '1', 'PYTHONIOENCODING': 'utf-8'}},
    )
