# TP11 — Applications web, Flask/Django et mobile

## Vérification

| Livrable | État | Preuve / limite |
|---|---|---|
| Application web | Réalisée | Frontend React/Vite responsive relié à l'API FastAPI; pages estimation, historique, simulateurs, marché, bibliothèque et administration. |
| Appels REST et états d'erreur | Réalisés | Contrat commun dans `frontend/src/api.js`; parcours couverts par les tests API existants. |
| Traçabilité des requêtes | Réalisée | L'API renvoie `X-Request-ID`, le journal associe cet identifiant à la route/latence, et le frontend le montre en référence lors d'une erreur. |
| Déploiement web | Réalisé et vérifié | Frontend Nginx avec proxy `/api`, image 1.14 déployée; API 1.9. `localhost:8080` sert le bundle `index-CGGPmxFE.js`, et l'API répond avec `X-Request-ID`. |
| Variante Flask | Réalisée et testée | `tp11-applications/web_flask/` : v1 naïve (`app_v1.py`, surface -5 -> 353 000 DH absurde) puis v2 (`app.py`) avec les bornes de l'API (-5 refusé, 422 en JSON). Témoin 1 305 000 DH. Voir [bilan-tp11](../tp11-applications/bilan-tp11.md). |
| Variante Django | Réalisée et testée | `tp11-applications/web_django/` (`immo_site` + `estimations`) : appelle `/v1/estimate` (JWT compte de service, timeout 5 s), historique `Verification` avec `request_id` retrouvé dans le journal de l'API; 3 tests Django OK. Voir [bilan-tp11](../tp11-applications/bilan-tp11.md). |
| Application mobile (React Native / Expo) | Réalisée, testée sans téléphone | `tp11-applications/app_mobile/` : couche service testée dans 5 situations (`essai.mjs`) + 429, `npx expo export --platform web` réussi. Mode avion non testable sans téléphone; aucun APK/IPA signé produit. Voir [bilan-tp11](../tp11-applications/bilan-tp11.md). |

Le marché affiché par l'application provient d'un jeu synthétique explicitement signalé comme simulé. Les écrans ne doivent pas être présentés comme des annonces ou des transactions observées.
