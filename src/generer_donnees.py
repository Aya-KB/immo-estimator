import os
import numpy as np
import pandas as pd

rng = np.random.default_rng(7)      # graine fixe : memes donnees pour tout le monde
N = 2000

# HYPOTHESES a verifier : ordres de grandeur du prix au m2 (DH)
PRIX_M2 = {'Casablanca': 13000, 'Rabat': 13500, 'Marrakech': 11000, 'Tanger': 10000,
           'Agadir': 9500, 'Fes': 7000, 'Meknes': 6500, 'Oujda': 5500,
           'Kenitra': 6000, 'El Jadida': 7000}
POIDS_VILLE = [0.25, 0.14, 0.14, 0.11, 0.09, 0.08, 0.05, 0.05, 0.05, 0.04]

# HYPOTHESES : (quartier, score de standing 1-10, frequence relative)
QUARTIERS = {
    'Casablanca': [('Anfa', 9, 2), ('Ain Diab', 9, 2), ('Gauthier', 8, 2), ('Maarif', 8, 4),
                   ('Bourgogne', 7, 2), ('Californie', 6, 3), ('Sidi Maarouf', 6, 4),
                   ('Ain Sebaa', 4, 3), ('Hay Hassani', 4, 3), ('Sidi Moumen', 2, 2)],
    'Rabat': [('Souissi', 9, 2), ('Hay Riad', 9, 3), ('Agdal', 8, 4), ('Ocean', 7, 3),
              ('Hassan', 7, 2), ('Yacoub El Mansour', 4, 3), ('Akkari', 3, 2),
              ('Takaddoum', 2, 2)],
    'Marrakech': [('Hivernage', 9, 2), ('Palmeraie', 9, 2), ('Gueliz', 8, 4),
                  ('Targa', 6, 3), ('Medina', 6, 3), ('Mhamid', 4, 3),
                  ('Sidi Youssef Ben Ali', 3, 2)],
    'Tanger': [('Malabata', 8, 3), ('Marshan', 8, 2), ('Iberia', 6, 3), ('Medina', 6, 2),
               ('Branes', 4, 3), ('Boukhalef', 3, 3)],
    'Agadir': [('Founty', 8, 3), ('Sonaba', 7, 3), ('Talborjt', 6, 3), ('Anza', 5, 2),
               ('Cite Dakhla', 4, 2), ('Hay Mohammadi', 3, 2)],
    'Fes': [('Ville Nouvelle', 8, 3), ('Narjiss', 7, 3), ('Atlas', 6, 3), ('Medina', 5, 3),
            ('Saiss', 5, 2), ('Route d Imouzzer', 4, 2)],
    'Meknes': [('Ville Nouvelle', 7, 3), ('Marjane', 6, 3), ('Bassatine', 6, 2),
               ('Medina', 5, 2), ('Hamria', 4, 3)],
    'Oujda': [('Centre-ville', 7, 3), ('Lazaret', 6, 2), ('Hay Al Qods', 5, 3),
              ('Al Massira', 4, 2), ('Sidi Yahya', 3, 2)],
    'Kenitra': [('Centre-ville', 7, 3), ('Mimosas', 6, 3), ('Bir Rami', 5, 3),
                ('Saknia', 4, 2), ('Ouled Oujih', 3, 2)],
    'El Jadida': [('Plateau', 7, 3), ('Centre-ville', 6, 3), ('Sidi Bouzid', 6, 2),
                  ('Hay Al Matar', 4, 2), ('Mazagan', 8, 2)],
}
RIAD_VILLES = {'Marrakech', 'Fes', 'Meknes', 'Tanger'}   # riads dans les medinas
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

quartier, score_q = [], []
for v, t in zip(ville, type_bien):
    if t == 'riad':
        liste = [q for q in QUARTIERS[v] if q[0] == 'Medina']
    else:
        liste = [q for q in QUARTIERS[v] if q[0] != 'Medina']
    p = np.array([q[2] for q in liste], dtype=float)
    q = liste[rng.choice(len(liste), p=p / p.sum())]
    quartier.append(q[0]); score_q.append(q[1])
score = np.clip(np.array(score_q) + rng.integers(-1, 2, N), 1, 10).astype(int)

surface = np.array([rng.integers(*SURFACE[t]) for t in type_bien])
chambres = np.where(type_bien == 'studio', 1,
                    np.clip(np.round(surface / rng.uniform(28, 45, N)), 1, 10)).astype(int)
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
prix = prix * rng.lognormal(0, 0.12, N)       # bruit
prix = (np.round(prix / 1000) * 1000).astype(int)

df = pd.DataFrame({'ville': ville, 'quartier': quartier, 'type_bien': type_bien,
                   'surface': surface, 'chambres': chambres, 'score_quartier': score,
                   'age': age, 'etage': etage, 'jardin': jardin, 'parking': parking,
                   'piscine': piscine, 'prix': prix})
os.makedirs('data/brut', exist_ok=True)
df.to_csv('data/brut/immobilier_simule.csv', index=False)
print('data/brut/immobilier_simule.csv :', len(df), 'lignes')
print(df.groupby('ville')['prix'].median().sort_values(ascending=False).to_string())
print(df.groupby('quartier')['score_quartier'].mean().round(1).sort_values(ascending=False).head(8).to_string())
print(df['quartier'].nunique(), 'quartiers differents')
