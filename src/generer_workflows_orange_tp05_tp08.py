"""Genere deux workflows Orange (.ows) a ouvrir dans Orange Canvas :

- reports/orange/tp05_comparaison_6_learners.ows : File -> Data Sampler 75 % -> 6 learners
  (Linear Regression, kNN + Normalize, Tree, Random Forest, Gradient Boosting, SVM + Normalize)
  -> Test and Score en « Test on test data » (Remaining Data = 25 %) + Save Model ;
- reports/orange/tp08_explain.ows : File -> Data Sampler -> Gradient Boosting -> Explain Model (SHAP),
  Feature Importance (permutation), ICE, Explain Prediction (necessite orange3-explain).

Les fichiers sont relus avec orangecanvas.scheme.readwrite pour verifier qu'ils se parsent.
"""
import os
from orangewidget.utils.filedialogs import RecentPath

from orangecanvas.registry import WidgetDescription
from orangecanvas.scheme import Scheme, SchemeLink, SchemeNode
from orangecanvas.scheme.readwrite import parse_ows_stream, scheme_to_ows_stream
from Orange.widgets.data.owdatasampler import OWDataSampler
from Orange.widgets.data.owfile import OWFile
from Orange.widgets.data.owpreprocess import OWPreprocess
from Orange.widgets.evaluate.owtestandscore import OWTestAndScore
from Orange.widgets.model.owgradientboosting import OWGradientBoosting
from Orange.widgets.model.owknn import OWKNNLearner
from Orange.widgets.model.owlinearregression import OWLinearRegression
from Orange.widgets.model.owrandomforest import OWRandomForest
from Orange.widgets.model.owsavemodel import OWSaveModel
from Orange.widgets.model.owsvm import OWSVM
from Orange.widgets.model.owtree import OWTreeLearner

RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
TAB = os.path.join(RACINE, 'data', 'prepare', 'immobilier_orange.tab')
DOSSIER = os.path.join(RACINE, 'reports', 'orange')


def desc(w):
    return WidgetDescription(**w.get_widget_description())


class Atelier:
    def __init__(self, titre, description):
        self.scheme = Scheme(title=titre, description=description)

    def noeud(self, widget, titre, pos, **props):
        n = SchemeNode(desc(widget), title=titre, position=pos, properties=props)
        self.scheme.add_node(n)
        return n

    def lien(self, a, sortie, b, entree):
        ch_out = next(c for c in a.description.outputs if c.name == sortie)
        ch_in = next(c for c in b.description.inputs if c.name == entree)
        self.scheme.add_link(SchemeLink(a, ch_out, b, ch_in))

    def ecrire(self, nom):
        chemin = os.path.join(DOSSIER, nom)
        with open(chemin, 'wb') as f:
            scheme_to_ows_stream(self.scheme, f, pretty=True)
        with open(chemin, 'rb') as f:
            relu = parse_ows_stream(f)
        print(f'{nom} : {len(relu.nodes)} widgets, {len(relu.links)} liens (relu OK)')


def fichier_et_echantillon(a):
    f = a.noeud(OWFile, 'Données simulées (2 000 biens)', (60, 250),
                source=OWFile.LOCAL_FILE, url=TAB, recent_urls=[TAB],
                # en mode fichier, OWFile lit active_path (sinon il retombe sur iris.tab)
                active_path=RecentPath(abspath=TAB.replace('\\', '/'), prefix=None, relpath=None, title=''))
    s = a.noeud(OWDataSampler, 'Data Sampler 75/25 (graine fixe)', (220, 250),
                sampling_type=0, sampleSizePercentage=75, use_seed=True, replacement=False, stratify=False)
    a.lien(f, 'Data', s, 'Data')
    return f, s


def tp05():
    a = Atelier('ImmoAI Maroc — Orange TP5 (6 learners)',
                'Comparaison de 6 learners sur 75 % / test 25 % — données simulées.')
    _, s = fichier_et_echantillon(a)
    norm = a.noeud(OWPreprocess, 'Normalize (kNN, SVM)', (220, 450),
                   storedsettings={'name': '', 'preprocessors': [
                       ('orange.preprocess.scale', {'method': 0})]})
    learners = [
        a.noeud(OWLinearRegression, 'Linear Regression', (420, 60)),
        a.noeud(OWKNNLearner, 'kNN (k=7, normalisé)', (420, 140), n_neighbors=7),
        a.noeud(OWTreeLearner, 'Tree', (420, 220), max_depth=10, limit_depth=True),
        a.noeud(OWRandomForest, 'Random Forest (100)', (420, 300), n_estimators=100, use_random_state=True),
        a.noeud(OWGradientBoosting, 'Gradient Boosting (300)', (420, 380)),
        a.noeud(OWSVM, 'SVM (RBF, normalisé)', (420, 460)),
    ]
    ts = a.noeud(OWTestAndScore, 'Test and Score (test 25 %)', (680, 250),
                 resampling=OWTestAndScore.TestOnTest)
    save = a.noeud(OWSaveModel, 'Save Model (.pkcls)', (680, 420),
                   filename=os.path.join(RACINE, 'models', 'orange', 'immo_orange_canvas.pkcls'))
    a.lien(s, 'Data Sample', ts, 'Data')
    a.lien(s, 'Remaining Data', ts, 'Test Data')
    for l in learners:
        a.lien(l, 'Learner', ts, 'Learner')
    a.lien(norm, 'Preprocessor', learners[1], 'Preprocessor')
    a.lien(norm, 'Preprocessor', learners[5], 'Preprocessor')
    a.lien(s, 'Data Sample', learners[4], 'Data')
    a.lien(learners[4], 'Model', save, 'Model')
    a.ecrire('tp05_comparaison_6_learners.ows')


def tp08():
    from orangecontrib.explain.widgets.owexplainmodel import OWExplainModel
    from orangecontrib.explain.widgets.owexplainprediction import OWExplainPrediction
    from orangecontrib.explain.widgets.owice import OWICE
    from orangecontrib.explain.widgets.owpermutationimportance import OWPermutationImportance
    a = Atelier('ImmoAI Maroc — Orange TP8 (Explain)',
                'Explicabilité du Gradient Boosting : SHAP, permutation, ICE, explication locale.')
    _, s = fichier_et_echantillon(a)
    gb = a.noeud(OWGradientBoosting, 'Gradient Boosting', (420, 250))
    a.lien(s, 'Data Sample', gb, 'Data')
    em = a.noeud(OWExplainModel, 'Explain Model (SHAP global)', (680, 80))
    fi = a.noeud(OWPermutationImportance, 'Feature Importance (permutation)', (680, 200))
    ice = a.noeud(OWICE, 'ICE (surface)', (680, 320))
    ep = a.noeud(OWExplainPrediction, 'Explain Prediction (un bien)', (680, 440))
    for w in (em, fi, ice):
        a.lien(gb, 'Model', w, 'Model')
        a.lien(s, 'Remaining Data', w, 'Data')
    a.lien(gb, 'Model', ep, 'Model')
    a.lien(s, 'Data Sample', ep, 'Background Data')
    a.lien(s, 'Remaining Data', ep, 'Data')
    a.ecrire('tp08_explain.ows')


if __name__ == '__main__':
    tp05()
    try:
        tp08()
    except ImportError as e:
        print('orange3-explain absent : tp08_explain.ows non généré', e)
