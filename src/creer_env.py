import os, secrets
if os.path.exists('.env'):
    raise SystemExit('.env existe deja : rien modifie')
mdp = secrets.token_urlsafe(12)
with open('.env', 'w') as f:
    f.write('JWT_SECRET=' + secrets.token_urlsafe(48) + '\n')
    f.write('ADMIN_EMAIL=admin@immoestimator.ma\n')
    f.write('ADMIN_PASSWORD=' + mdp + '\n')
print('.env cree. Mot de passe admin :', mdp)
