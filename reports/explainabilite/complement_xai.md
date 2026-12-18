# Compléments XAI

- PDP/ICE: `pdp_ice.png`, calculés en log-prix.
- Surrogate global: arbre de profondeur 4; fidélité R²=0.8310; règles dans `surrogate_arbre.txt`.
- Explication locale de type LIME implémentée par régression locale pondérée sur 3 graines (`explication_locale_stabilite.csv`) et package officiel `lime` sur 3 graines (`lime_stabilite.csv`).
- Contrefactuel: observation proche parmi les biens du dataset simulé; ce n’est ni une intervention causale ni une recommandation.
- `demonstration_fuite_cible.json` montre une expérience volontairement invalide.
- Métriques Fairlearn `fairlearn_groupes.csv` et écarts `fairlearn_ecarts.csv`, par ville/type au test. Ces catégories ne sont pas des attributs protégés et ne permettent pas une certification d’équité.
