import json, urllib.request, urllib.error
env = dict(l.split('=', 1) for l in open('.env').read().splitlines() if '=' in l)
base = 'http://localhost:8101'


def appel(chemin, corps=None, jeton=None):
    en = {'Content-Type': 'application/json'}
    if jeton:
        en['Authorization'] = 'Bearer ' + jeton
    req = urllib.request.Request(base + chemin, json.dumps(corps).encode() if corps else None, en)
    try:
        r = urllib.request.urlopen(req, timeout=10)
        return r.status, json.load(r)
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:200]


code, rep = appel('/auth/login', {'email': env['ADMIN_EMAIL'], 'mot_de_passe': env['ADMIN_PASSWORD']})
print('connexion admin :', code)
if code == 200:
    print('role :', rep['role'])
    print('stats :', appel('/admin/stats', jeton=rep['access_token']))
else:
    print(rep)
