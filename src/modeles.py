import numpy as np
from Orange.data import ContinuousVariable, Domain, Table
from Orange.regression import GBRegressor
from sklearn.ensemble import ExtraTreesRegressor, HistGradientBoostingRegressor, RandomForestRegressor
from sklearn.linear_model import Lasso, LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.neighbors import KNeighborsRegressor
from sklearn.neural_network import MLPRegressor
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVR
from sklearn.tree import DecisionTreeRegressor

NOMS = {'regression_lineaire': 'Regression lineaire', 'gradient_boosting': 'Gradient Boosting', 'lasso': 'Lasso',
        'knn': 'kNN (normalise)', 'arbre': 'Arbre de decision', 'foret': 'Foret aleatoire',
        'extra_trees': 'Extra Trees', 'boosting': 'Histogram Gradient Boosting',
        'boosting_monotone': 'Boosting monotone', 'svr': 'SVR',
        'reseau_neurones': 'Reseau de neurones'}

ORIGINE = {'regression_lineaire': 'TP5 Orange (regression lineaire)',
           'gradient_boosting': 'TP5 Orange (Orange3 GBRegressor)',
           'lasso': 'TP5 FLAML (lrl1)', 'knn': 'TP5 Orange', 'arbre': 'TP5, TP8',
           'foret': 'TP1, TP2, TP3, TP5', 'extra_trees': 'TP5 FLAML, TP6 H2O (XRT)',
           'boosting': 'TP6 H2O (GBM), TP8 (HistGradientBoosting)',
           'boosting_monotone': 'TP8 (monotonie)',
           'svr': 'TP5 Orange (SVM)',
           'reseau_neurones': 'TP6 H2O (Deep Learning)'}

# hypotheses metier (TP8) : +1 = le prix monte avec la variable, -1 = il baisse
MONOTONIE = {'surface': 1, 'score_quartier': 1, 'age': -1,
             'jardin': 1, 'parking': 1, 'piscine': 1}


def fabriquer(nom):
    if nom == 'regression_lineaire':
        return make_pipeline(StandardScaler(), LinearRegression())
    if nom == 'gradient_boosting':
        return ModeleOrangeGradientBoosting()
    if nom == 'lasso':
        return make_pipeline(StandardScaler(), Lasso(alpha=0.001, max_iter=20000))
    if nom == 'knn':
        return make_pipeline(StandardScaler(), KNeighborsRegressor(n_neighbors=7, weights='distance'))
    if nom == 'arbre':
        return DecisionTreeRegressor(max_depth=10, random_state=42)
    if nom == 'foret':
        return RandomForestRegressor(n_estimators=300, max_depth=14, random_state=42)
    if nom == 'extra_trees':
        return ExtraTreesRegressor(n_estimators=300, max_depth=14, random_state=42)
    if nom == 'boosting':
        return HistGradientBoostingRegressor(max_iter=300, learning_rate=0.08,
                                             max_depth=6, random_state=42)
    if nom == 'boosting_monotone':
        return HistGradientBoostingRegressor(max_iter=300, learning_rate=0.08, max_depth=6,
                                             monotonic_cst=MONOTONIE, random_state=42)
    if nom == 'svr':
        return make_pipeline(StandardScaler(), SVR(C=10, epsilon=0.05))
    if nom == 'reseau_neurones':
        return make_pipeline(StandardScaler(),
                             MLPRegressor(hidden_layer_sizes=(64, 32), max_iter=800, random_state=42))
    raise SystemExit('modele inconnu : ' + nom)


class ModeleOrangeGradientBoosting:
    """Adaptateur minimal pour employer le learner Orange dans la CV sklearn-like."""
    def __init__(self):
        self.learner = GBRegressor(n_estimators=100, learning_rate=0.1,
                                   max_depth=3, random_state=42)

    @staticmethod
    def _table(X, y=None):
        variables = [ContinuousVariable(str(nom)) for nom in X.columns]
        domaine = Domain(variables, ContinuousVariable('log_prix'))
        cible = np.zeros(len(X), dtype=float) if y is None else np.asarray(y, dtype=float)
        return Table.from_numpy(domaine, np.asarray(X, dtype=float), cible)

    def fit(self, X, y):
        self.modele = self.learner(self._table(X, y))
        return self

    def predict(self, X):
        return np.asarray(self.modele(self._table(X)), dtype=float).reshape(-1)


def metriques(y_log, p_log):
    """y_log et p_log sont des logarithmes de prix ; les erreurs sont mesurees en DH."""
    y_log, p_log = np.asarray(y_log), np.asarray(p_log)
    v, p = np.exp(y_log), np.exp(p_log)
    err = np.abs(p - v) / v
    return {'r2_log': float(r2_score(y_log, p_log)), 'r2_dh': float(r2_score(v, p)),
            'mae_dh': float(mean_absolute_error(v, p)),
            'erreur_relative_mediane': float(np.median(err)),
            'marge_p80': float(np.quantile(err, 0.8))}
