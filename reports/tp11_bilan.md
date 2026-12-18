# TP11 — Applications web, Flask/Django et mobile

## Vérification

| Livrable | État | Preuve / limite |
|---|---|---|
| Application web | Réalisée | Frontend React/Vite responsive relié à l'API FastAPI; pages estimation, historique, simulateurs, marché, bibliothèque et administration. |
| Appels REST et états d'erreur | Réalisés | Contrat commun dans `frontend/src/api.js`; parcours couverts par les tests API existants. |
| Traçabilité des requêtes | Réalisée | L'API renvoie `X-Request-ID`, le journal associe cet identifiant à la route/latence, et le frontend le montre en référence lors d'une erreur. |
| Déploiement web | Réalisé et vérifié | Frontend Nginx avec proxy `/api`, image 1.14 déployée; API 1.9. `localhost:8080` sert le bundle `index-CGGPmxFE.js`, et l'API répond avec `X-Request-ID`. |
| Variante Flask ou Django | Non réalisée | Le projet conserve une seule API FastAPI. Le TP est appliqué dans l'application choisie, pas reproduit dans ces frameworks. |
| Application mobile native | Hors application livrée | L'interface web est responsive; aucun paquet Android/iOS natif n'est produit. |

Le marché affiché par l'application provient d'un jeu synthétique explicitement signalé comme simulé. Les écrans ne doivent pas être présentés comme des annonces ou des transactions observées.
