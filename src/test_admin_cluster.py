"""Vérification manuelle du serveur admin local, lancée seulement explicitement."""
import json
import urllib.request
import urllib.error
from pathlib import Path

BASE = 'http://localhost:8101'


def appel(chemin, corps=None, jeton=None):
    entetes = {'Content-Type': 'application/json'}
    if jeton:
        entetes['Authorization'] = 'Bearer ' + jeton
    requete = urllib.request.Request(
        BASE + chemin, json.dumps(corps).encode() if corps else None, entetes)
    try:
        with urllib.request.urlopen(requete, timeout=10) as reponse:
            return reponse.status, json.load(reponse)
    except urllib.error.HTTPError as erreur:
        return erreur.code, erreur.read().decode()[:200]


def main():
    chemin_env = Path('.env')
    if not chemin_env.is_file():
        raise SystemExit('Fichier .env absent; configurez le serveur de test.')
    env = dict(ligne.split('=', 1) for ligne in chemin_env.read_text(encoding='utf-8').splitlines()
               if '=' in ligne and not ligne.lstrip().startswith('#'))
    code, resultat = appel('/auth/login', {
        'email': env['ADMIN_EMAIL'], 'mot_de_passe': env['ADMIN_PASSWORD']})
    print('connexion admin :', code)
    if code == 200:
        print('role :', resultat['role'])
        print('stats :', appel('/admin/stats', jeton=resultat['access_token']))
    else:
        print(resultat)


if __name__ == '__main__':
    main()
