# Dictionnaire de donnees ImmoEstimator

Jeu : immobilier_simule.csv, 2000 lignes, 12 colonnes, aucune valeur manquante, donnees SIMULEES.

| Colonne | Type | Signification | Role | Min | Max | Moyenne |
|---|---|---|---|---|---|---|
| ville | texte (10 valeurs) | ville du bien | entree du modele (one-hot) |  |  |  |
| quartier | texte (51 valeurs) | quartier de la ville | non utilise (le score le resume) |  |  |  |
| type_bien | texte (5 valeurs) | appartement, maison, studio, villa, riad | entree (one-hot) |  |  |  |
| surface | reel | surface en m2 | entree | 20 | 595 | 152.2 |
| chambres | entier | nombre de chambres | entree | 1 | 10 | 4.0 |
| score_quartier | entier 1-10 | standing du quartier | entree | 1 | 10 | 6.1 |
| age | entier | age du bien en annees | entree | 0 | 45 | 22.4 |
| etage | entier | etage (0 pour maison, villa, riad) | entree | 0 | 10 | 3.0 |
| jardin | 0/1 | presence d un jardin | entree | 0 | 1 | 0.2 |
| parking | 0/1 | presence d un parking | entree | 0 | 1 | 0.6 |
| piscine | 0/1 | presence d une piscine | entree | 0 | 1 | 0.1 |
| prix | entier | prix du bien en DH | SORTIE (le modele predit log(prix)) | 99000 | 12035000 | 1542966.0 |

## Entrees du modele (25 variables apres preparation)

surface, chambres, score_quartier, age, etage, jardin, parking, piscine, surface_par_chambre, equipements, ville_Casablanca, ville_Rabat, ville_Marrakech, ville_Tanger, ville_Agadir, ville_Fes, ville_Meknes, ville_Oujda, ville_Kenitra, ville_El Jadida, type_appartement, type_maison, type_studio, type_villa, type_riad

## Sortie

Prix estime en DH (exponentielle de la prediction du log du prix), avec une fourchette
[bas, haut] = prix x (1 -/+ marge), la marge etant l erreur relative que 80 % des biens ne depassent pas.
