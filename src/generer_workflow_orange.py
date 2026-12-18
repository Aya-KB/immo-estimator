"""Construit le jeu .tab et un workflow Orange exécutable de TP5."""
import os

import numpy as np
from Orange.data import ContinuousVariable, DiscreteVariable, Domain, Table
from Orange.regression import GBRegressor
from orangecanvas.scheme import Scheme, SchemeLink, SchemeNode
from orangecanvas.scheme.readwrite import scheme_to_ows_stream
from orangecanvas.registry import WidgetDescription

from Orange.widgets.data.owfile import OWFile
from Orange.widgets.model.owgradientboosting import OWGradientBoosting
from Orange.widgets.evaluate.owtestandscore import OWTestAndScore

from commun import CSV, NUM, TYPES, VILLES, charger, nettoyer


RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
DOSSIER = os.path.join(RACINE, 'data', 'prepare')
os.makedirs(DOSSIER, exist_ok=True)
FICHIER_TAB = os.path.join(DOSSIER, 'immobilier_orange.tab')
FICHIER_OWS = os.path.join(RACINE, 'reports', 'orange', 'comparaison_gradient_boosting.ows')
os.makedirs(os.path.dirname(FICHIER_OWS), exist_ok=True)

# Orange lit nativement les variables continues/discrètes et le rôle cible.
df = nettoyer(charger(CSV))
variables = [ContinuousVariable(n) for n in NUM]
variables += [DiscreteVariable('ville', values=VILLES),
              DiscreteVariable('type_bien', values=TYPES)]
cible = ContinuousVariable('prix')
domaine = Domain(variables, cible)
X = np.column_stack([
    df[NUM].to_numpy(dtype=float),
    df['ville'].map({v: i for i, v in enumerate(VILLES)}).to_numpy(dtype=float),
    df['type_bien'].map({v: i for i, v in enumerate(TYPES)}).to_numpy(dtype=float),
])
table = Table.from_numpy(domaine, X, df['prix'].to_numpy(dtype=float))
table.name = 'Immobilier simulé — 2 000 biens'
table.attributes['source'] = 'jeu simulé du projet; prix non réels'
table.save(FICHIER_TAB)

# Vérifie l'import et une vraie exécution du learner Orange avant d'écrire le workflow.
chargee = Table(FICHIER_TAB)
if len(chargee) != len(df) or chargee.domain.class_var.name != 'prix':
    raise RuntimeError('Le fichier Orange ne conserve pas les lignes ou la cible prix.')
modele = GBRegressor(n_estimators=100, learning_rate=0.1, max_depth=3,
                     random_state=42)(chargee)
pred = np.asarray(modele(chargee[:10]), dtype=float)
if not np.isfinite(pred).all() or np.any(pred <= 0):
    raise RuntimeError('Le Gradient Boosting Orange produit des prédictions invalides.')

def description(widget):
    return WidgetDescription(**widget.get_widget_description())

desc_file = description(OWFile)
desc_gb = description(OWGradientBoosting)
desc_score = description(OWTestAndScore)
scheme = Scheme(title='ImmoAI Maroc — Orange TP5',
                description='Gradient Boosting Orange sur le jeu immobilier simulé.')
nodes = {
    'fichier': SchemeNode(desc_file, title='Données simulées (2 000 biens)',
                          position=(120, 190), properties={
                              'source': OWFile.LOCAL_FILE,
                              'url': FICHIER_TAB,
                              'recent_urls': [FICHIER_TAB],
                          }),
    'gb': SchemeNode(desc_gb, title='Gradient Boosting Orange',
                     position=(430, 100), properties={
                         'n_estimators': 100, 'learning_rate': 0.1,
                         'max_depth': 3, 'random_state': True,
                         'subsample': 1, 'min_samples_split': 2,
                     }),
    'score': SchemeNode(desc_score, title='Validation croisée (5 plis)',
                        position=(760, 190), properties={
                            'resampling': OWTestAndScore.KFold,
                            'n_folds': 5,
                            'cv_stratified': False,
                        }),
}
for node in nodes.values():
    scheme.add_node(node)

def channel(description, collection, name):
    return next(ch for ch in getattr(description, collection) if ch.name == name)

scheme.add_link(SchemeLink(nodes['fichier'], channel(desc_file, 'outputs', 'Data'),
                           nodes['gb'], channel(desc_gb, 'inputs', 'Data')))
scheme.add_link(SchemeLink(nodes['fichier'], channel(desc_file, 'outputs', 'Data'),
                           nodes['score'], channel(desc_score, 'inputs', 'Data')))
scheme.add_link(SchemeLink(nodes['gb'], channel(desc_gb, 'outputs', 'Learner'),
                           nodes['score'], channel(desc_score, 'inputs', 'Learner')))
with open(FICHIER_OWS, 'wb') as stream:
    scheme_to_ows_stream(scheme, stream, pretty=True)

print(f'Données Orange : {FICHIER_TAB} ({len(chargee)} lignes, cible prix)')
print(f'Workflow Orange : {FICHIER_OWS}')
print(f'Orange GBRegressor vérifié sur 10 biens : {pred.round(0).astype(int).tolist()} DH')
