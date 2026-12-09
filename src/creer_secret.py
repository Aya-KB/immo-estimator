import subprocess
valeurs = dict(l.split('=', 1) for l in open('.env').read().splitlines() if '=' in l)
cmd = ['kubectl', 'create', 'secret', 'generic', 'immo-secrets']
cmd += ['--from-literal=' + k + '=' + v for k, v in valeurs.items()]
subprocess.run(cmd, check=True)
