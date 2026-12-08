import numpy as np
import pandas as pd

CSV = 'data/brut/immobilier_simule.csv'
VILLES = ['Casablanca', 'Rabat', 'Marrakech', 'Tanger', 'Agadir',
          'Fes', 'Meknes', 'Oujda', 'Kenitra', 'El Jadida']
TYPES = ['appartement', 'maison', 'studio', 'villa', 'riad']
NUM = ['surface', 'chambres', 'score_quartier', 'age', 'etage', 'jardin', 'parking', 'piscine']


def charger(chemin=CSV):
    return pd.read_csv(chemin)


def nettoyer(df):
    """Retire les lignes invalides. N'utilise JAMAIS la cible pour decider du reste."""
    df = df.drop_duplicates().copy()
    df = df[df['ville'].isin(VILLES) & df['type_bien'].isin(TYPES)]
    df = df[(df['surface'] > 0) & (df['prix'] > 0)]
    df = df.dropna(subset=NUM + ['ville', 'type_bien', 'prix'])
    return df.reset_index(drop=True)


def construire(df):
    """Tableau numerique : X (variables), y (log du prix)."""
    X = df[NUM].astype(float).copy()
    X['surface_par_chambre'] = X['surface'] / X['chambres'].clip(lower=1)
    X['equipements'] = X['jardin'] + X['parking'] + X['piscine']
    for v in VILLES:                      # colonnes fixes : meme schema a l'entrainement et en API
        X['ville_' + v] = (df['ville'] == v).astype(float)
    for t in TYPES:
        X['type_' + t] = (df['type_bien'] == t).astype(float)
    y = np.log(df['prix']) if 'prix' in df else None
    return X, y
