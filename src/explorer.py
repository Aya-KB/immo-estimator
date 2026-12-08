import sys
sys.path.insert(0, 'src')
import pandas as pd
from commun import charger, nettoyer, construire

pd.set_option('display.width', 140)
df = charger()
print('dimensions :', df.shape)
print('colonnes :', list(df.columns))
print('\nvaleurs manquantes :'); print(df.isna().sum().to_string())
print('\nprix (DH) :'); print(df['prix'].describe().round(0).to_string())
print('\nrepartition par ville :'); print(df['ville'].value_counts().to_string())
print('\nrepartition par type :'); print(df['type_bien'].value_counts().to_string())
print('\nprix median par type :'); print(df.groupby('type_bien')['prix'].median().to_string())
print('\ncorrelation avec le prix :')
print(df.select_dtypes('number').corr()['prix'].drop('prix').round(2).sort_values().to_string())

net = nettoyer(df)
X, y = construire(net)
print('\napres nettoyage :', len(net), 'lignes | variables :', X.shape[1])
