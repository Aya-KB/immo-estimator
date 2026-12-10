p = 'api/main.py'
s = open(p).read()
if 'VERSION_API' in s:
    raise SystemExit('correction deja appliquee')


def remplacer(ancien, nouveau):
    global s
    assert ancien in s, 'introuvable : ' + ancien
    s = s.replace(ancien, nouveau, 1)


remplacer('import secrets\n', 'import secrets\nimport socket\n')
remplacer('con = sqlite3.connect(DB_PATH)', 'con = sqlite3.connect(DB_PATH, timeout=30)')
remplacer('INSERT INTO users(', 'INSERT OR IGNORE INTO users(')
remplacer('app = FastAPI(title="ImmoEstimator API", version="1.0.0")',
          'VERSION_API = "1.1"\nHOTE = socket.gethostname()\n'
          'app = FastAPI(title="ImmoEstimator API", version=VERSION_API)')
remplacer('return {"statut": "ok", "modele_charge": "m" in MODELE, "version_modele": MODELE["version"]}',
          'return {"statut": "ok", "modele_charge": "m" in MODELE, "version_modele": MODELE["version"],\n'
          '            "version_api": VERSION_API, "hote": HOTE}')
open(p, 'w').write(s)
print('api/main.py corrige')
