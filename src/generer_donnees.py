import os
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)      # graine fixe : memes donnees pour tout le monde
N = 2000

# HYPOTHESES a verifier : ordres de grandeur du prix au m2 (DH), a ajuster
# avec des sources (annonces Mubawab/Avito, rapports ANCFCC, presse immobiliere).
PRIX_M2 = {'Casablanca': 13000, 'Rabat': 13500, 'Marrakech': 11000, 'Tanger': 10000,
           'Agadir': 9500, 'Fes': 7000, 'Meknes': 6500, 'Oujda': 5500,
           'Kenitra': 6000, 'El Jadida': 7000}
POIDS_VILLE = [0.25, 0.14, 0.14, 0.11, 0.09, 0.08, 0.05, 0.05, 0.05, 0.04]
RIAD_VILLES = {'Marrakech', 'Fes', 'Meknes', 'Tanger'}   # riads surtout dans les medinas
TYPES = ['appartement', 'maison', 'studio', 'villa', 'riad']
POIDS_TYPE = [0.45, 0.20, 0.15, 0.12, 0.08]
SURFACE = {'appartement': (50, 150), 'maison': (80, 300), 'studio': (20, 45),
           'villa': (200, 600), 'riad': (100, 350)}
COEF_TYPE = {'appartement': 1.0, 'maison': 0.85, 'studio': 1.1, 'villa': 1.25, 'riad': 1.15}
P_JARDIN = {'appartement': 0, 'studio': 0, 'maison': 0.6, 'villa': 0.9, 'riad': 0.1}
P_PISCINE = {'appartement': 0, 'studio': 0, 'maison': 0.08, 'villa': 0.5, 'riad': 0.15}
P_PARKING = {'appartement': 0.55, 'studio': 0.25, 'maison': 0.6, 'villa': 0.95, 'riad': 0.1}

ville = rng.choice(list(PRIX_M2), N, p=POIDS_VILLE)
type_bien = rng.choice(TYPES, N, p=POIDS_TYPE)
type_bien = np.where((type_bien == 'riad') & ~np.isin(ville, list(RIAD_VILLES)),
                     'maison', type_bien)

surface = np.array([rng.integers(*SURFACE[t]) for t in type_bien])
chambres = np.where(type_bien == 'studio', 1,
                    np.clip(np.round(surface / rng.uniform(28, 45, N)), 1, 10)).astype(int)
score = np.clip(np.round(rng.normal(6, 2, N)), 1, 10).astype(int)   # score du quartier, 1 a 10
age = rng.integers(0, 46, N)
etage = np.where(np.isin(type_bien, ['appartement', 'studio']), rng.integers(0, 11, N), 0)
jardin = np.array([rng.random() < P_JARDIN[t] for t in type_bien]).astype(int)
piscine = np.array([rng.random() < P_PISCINE[t] for t in type_bien]).astype(int)
parking = np.array([rng.random() < P_PARKING[t] for t in type_bien]).astype(int)

base = (surface * np.array([PRIX_M2[v] for v in ville])
        * np.array([COEF_TYPE[t] for t in type_bien])
        * (1 + 0.06 * (score - 5.5))          # effet quartier
        * (1 - 0.008 * age)                   # vetuste
        * (1 + 0.01 * etage))                 # etage eleve
prix = base * (1 + 0.05 * jardin) + 250000 * piscine + 60000 * parking
prix = prix * rng.lognormal(0, 0.12, N)       # bruit : le marche n'est pas deterministe
prix = (np.round(prix / 1000) * 1000).astype(int)

df = pd.DataFrame({'ville': ville, 'type_bien': type_bien, 'surface': surface,
                   'chambres': chambres, 'score_quartier': score, 'age': age,
                   'etage': etage, 'jardin': jardin, 'parking': parking,
                   'piscine': piscine, 'prix': prix})
os.makedirs('data/brut', exist_ok=True)
df.to_csv('data/brut/immobilier_simule.csv', index=False)
print('data/brut/immobilier_simule.csv :', len(df), 'lignes')
print(df.groupby('ville')['prix'].median().sort_values(ascending=False).to_string())
print(df['type_bien'].value_counts().to_string())
