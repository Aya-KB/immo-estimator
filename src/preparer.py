import os, sys, yaml
sys.path.insert(0, 'src')
from sklearn.model_selection import train_test_split
from commun import charger, nettoyer, construire

p = yaml.safe_load(open('params.yaml'))['preparation']
df = nettoyer(charger())
X, y = construire(df)
Xtr, Xte, ytr, yte = train_test_split(X, y, test_size=p['test_size'],
                                      random_state=p['random_state'])
os.makedirs('data/prepare', exist_ok=True)
Xtr.assign(log_prix=ytr).to_csv('data/prepare/train.csv', index=False)
Xte.assign(log_prix=yte).to_csv('data/prepare/test.csv', index=False)
print('preparation :', len(Xtr), 'lignes train /', len(Xte), 'lignes test')
