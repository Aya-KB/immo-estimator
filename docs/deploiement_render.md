# Mise en ligne gratuite sur Render

ImmoAI Maroc est publié comme **un seul service web** Render (offre gratuite) :
l'image `Dockerfile.render` construit l'interface React puis la sert avec l'API FastAPI.
L'interface est à la racine du site et l'API sous `/api`, exactement comme derrière nginx
dans le déploiement Kubernetes.

| Élément | Fichier |
|---|---|
| Image unique (interface + API) | `Dockerfile.render` |
| Point d'entrée (site + `/api`) | `api/render_app.py` |
| Description du service (Blueprint) | `render.yaml` |

## Étapes (une seule fois, environ 10 minutes)

1. Créer un compte sur <https://render.com> avec **« Sign in with GitHub »**.
2. Tableau de bord Render : **New → Blueprint**.
3. Autoriser l'accès au dépôt **`immo-estimator`** puis le sélectionner.
4. Render lit `render.yaml` et affiche le service `immoai-maroc`. Il demande trois valeurs :
   - `ADMIN_EMAIL` : l'e-mail du compte administrateur ;
   - `ADMIN_PASSWORD` : un mot de passe solide (au moins 12 caractères) ;
   - `GROQ_API_KEY` : facultatif, laisser vide pour que le copilote réponde avec les guides locaux.

   `JWT_SECRET` est généré automatiquement par Render. Aucun secret n'est dans Git.
5. Cliquer sur **Apply**. La première construction prend 5 à 10 minutes.
6. L'adresse publique s'affiche en haut du service, par exemple `https://immoai-maroc.onrender.com`.

Chaque `git push` sur `main` redéploie automatiquement (`autoDeploy: true`).

## Vérifier

- `https://<adresse>/health` répond `{"statut":"ok","modele_charge":true,...}` ;
- la page d'accueil s'ouvre ; on peut créer un compte, estimer un bien, exporter en Excel ;
- avec le compte administrateur : menu **Administration** (console, journal d'audit, exports).

## Limites de l'offre gratuite

| Limite | Conséquence | Conseil |
|---|---|---|
| Mise en veille après 15 min sans visite | La première visite suivante attend 30 à 60 s | Ouvrir le site quelques minutes avant la démonstration |
| Disque non persistant | Comptes et estimations sont effacés à chaque redéploiement ou redémarrage | Suffisant pour une démonstration ; le compte admin est recréé automatiquement au démarrage |
| 512 Mo de mémoire | L'API mesurée utilise environ 260 Mo | Rien à faire |

Pour garder les données, il faudrait un disque persistant ou une base gérée (offres payantes).
