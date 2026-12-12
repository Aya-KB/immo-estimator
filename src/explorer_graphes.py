import sys
sys.path.insert(0, 'src')
import numpy as np
import matplotlib; matplotlib.use('Agg')
import matplotlib.pyplot as plt
from commun import charger, nettoyer, construire

brut = charger()
df = nettoyer(brut)
X, y = construire(df)

# ---------- dictionnaire de donnees (entrees et sortie) ----------
desc = {
    'ville': ('texte (10 valeurs)', 'ville du bien', 'entree du modele (one-hot)'),
    'quartier': ('texte (51 valeurs)', 'quartier de la ville', "non utilise (le score le resume)"),
    'type_bien': ('texte (5 valeurs)', 'appartement, maison, studio, villa, riad', 'entree (one-hot)'),
    'surface': ('reel', 'surface en m2', 'entree'),
    'chambres': ('entier', 'nombre de chambres', 'entree'),
    'score_quartier': ('entier 1-10', 'standing du quartier', 'entree'),
    'age': ('entier', 'age du bien en annees', 'entree'),
    'etage': ('entier', 'etage (0 pour maison, villa, riad)', 'entree'),
    'jardin': ('0/1', 'presence d un jardin', 'entree'),
    'parking': ('0/1', 'presence d un parking', 'entree'),
    'piscine': ('0/1', 'presence d une piscine', 'entree'),
    'prix': ('entier', 'prix du bien en DH', 'SORTIE (le modele predit log(prix))'),
}
L = ['# Dictionnaire de donnees ImmoEstimator', '',
     'Jeu : immobilier_simule.csv, %d lignes, %d colonnes, aucune valeur manquante, donnees SIMULEES.' % brut.shape, '',
     '| Colonne | Type | Signification | Role | Min | Max | Moyenne |', '|---|---|---|---|---|---|---|']
for c in brut.columns:
    t, d, r = desc[c]
    if brut[c].dtype.kind in 'if':
        mm = (str(brut[c].min()), str(brut[c].max()), '%.1f' % brut[c].mean())
    else:
        mm = ('', '', '')
    L.append('| %s | %s | %s | %s | %s | %s | %s |' % ((c, t, d, r) + mm))
L += ['', '## Entrees du modele (%d variables apres preparation)' % X.shape[1], '',
      ', '.join(X.columns), '',
      '## Sortie', '',
      'Prix estime en DH (exponentielle de la prediction du log du prix), avec une fourchette',
      '[bas, haut] = prix x (1 -/+ marge), la marge etant l erreur relative que 80 % des biens ne depassent pas.']
open('reports/dictionnaire_donnees.md', 'w').write('\n'.join(L) + '\n')

# ---------- graphiques ----------
fig, ax = plt.subplots(2, 2, figsize=(13, 9))
ax[0, 0].hist(df['prix'] / 1e6, bins=50, color='#d4a84b')
ax[0, 0].set_title('Distribution des prix'); ax[0, 0].set_xlabel('prix (M DH)')
villes = df.groupby('ville')['prix'].median().sort_values().index
ax[0, 1].boxplot([df.loc[df.ville == v, 'prix'] / 1e6 for v in villes], tick_labels=list(villes), vert=True)
ax[0, 1].set_yscale('log'); ax[0, 1].set_title('Prix par ville (echelle log)')
ax[0, 1].tick_params(axis='x', rotation=60); ax[0, 1].set_ylabel('prix (M DH)')
for t in sorted(df.type_bien.unique()):
    d = df[df.type_bien == t]
    ax[1, 0].scatter(d['surface'], d['prix'] / 1e6, s=8, label=t, alpha=0.6)
ax[1, 0].set_yscale('log'); ax[1, 0].legend(fontsize=8)
ax[1, 0].set_title('Prix selon la surface'); ax[1, 0].set_xlabel('surface (m2)'); ax[1, 0].set_ylabel('prix (M DH)')
num = df.select_dtypes('number')
cor = num.corr()
im = ax[1, 1].imshow(cor, cmap='coolwarm', vmin=-1, vmax=1)
ax[1, 1].set_xticks(range(len(cor))); ax[1, 1].set_xticklabels(cor.columns, rotation=60, fontsize=8)
ax[1, 1].set_yticks(range(len(cor))); ax[1, 1].set_yticklabels(cor.columns, fontsize=8)
ax[1, 1].set_title('Correlations'); fig.colorbar(im, ax=ax[1, 1])
plt.tight_layout(); plt.savefig('reports/figures/exploration.png', dpi=110)
print('lignes', len(df), '| variables du modele', X.shape[1])
print('prix DH : min', int(df.prix.min()), '| mediane', int(df.prix.median()), '| max', int(df.prix.max()))
print('graphique : reports/figures/exploration.png | dictionnaire : reports/dictionnaire_donnees.md')
