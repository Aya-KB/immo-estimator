# ImmoAI Maroc — points clés pour la présentation

Chaque point renvoie à une preuve exécutée dans le dépôt. Les données sont **simulées**
(2 000 biens, 10 villes) : les chiffres décrivent ce jeu, pas le marché réel.

## Architecture MLOps globale

```mermaid
flowchart LR
  subgraph Donnees
    G[generer_donnees.py] --> CSV[(immobilier_simule.csv<br/>DVC)]
  end
  subgraph Pipeline_DVC["Pipeline DVC (CT)"]
    CSV --> V[valider<br/>qualité + nettoyage] --> P[preparer<br/>75/25, graine 42] --> E[entrainer<br/>boosting monotone] --> EV[evaluer] --> Q{quality gate<br/>R² DH ≥ 0,90}
  end
  Q -- accepté --> MLF[(MLflow<br/>registre immo-prix<br/>alias production/staging)]
  Q -- refusé --> STOP[aucune promotion]
  MLF --> EXP[models/prod] --> API[FastAPI 2.0<br/>JWT, rôles, SHAP, dérive]
  API --> FRONT[React/Vite<br/>Nginx]
  API --> FLASK[Flask / Django] & MOB[App mobile Expo]
  subgraph Orchestration
    PF[Prefect<br/>cron lundi 6 h] --> Pipeline_DVC
    NR[Node-RED<br/>bouton + surveillance] --> PF
    NR -. /health toutes les 10 s .-> API
  end
  subgraph Deploiement
    GH[GitHub Actions<br/>CI · CD · CT] --> IMG[(images Docker<br/>non-root, sans secret)] --> K8S[Kubernetes<br/>4 pods API · 2 pods front]
  end
```

## 1. Entraîner plusieurs modèles dans Orange et justifier le choix

Outil low-code retenu : **Orange 3.41** (KNIME écarté, un seul outil). Six learners, découpage 75/25 (graine 42),
validation croisée 5 plis + jeu test (`src/orange_tp05.py`, `reports/orange/resultats_orange.md`, workflow `tp05_comparaison_6_learners.ows`) :

| Learner Orange | R² CV 5 plis | R² test | MAE test (DH) |
|---|---|---:|---:|
| **Gradient Boosting** | 0,9526 ± 0,0095 | **0,9635** | 177 025 |
| Random Forest (100 arbres) | 0,9321 ± 0,0151 | 0,9312 | 235 871 |
| Régression linéaire | 0,8839 ± 0,0165 | 0,8971 | 307 086 |
| Arbre (profondeur 10) | 0,8730 ± 0,0452 | 0,8882 | 296 513 |
| kNN (k=7, normalisé) | 0,8646 ± 0,0164 | 0,8904 | 335 923 |
| SVM (RBF) | −0,0979 | −0,0818 | 921 649 |

Orange désigne le **Gradient Boosting**, la même famille que le modèle de production. La forêt passe de
0,9209 (10 arbres) à 0,9312 (100 arbres). Le SVM échoue car la cible en DH n'est pas normalisée,
une leçon de préparation des données.

Le même protocole en Python, avec 11 modèles et la contrainte de monotonie (`reports/resultats/comparaison_cv.md`) :

| Modèle | CV R² DH (moy ± σ) | Test R² DH | MAE test (DH) |
|---|---|---:|---:|
| **Boosting monotone (retenu)** | 0,9640 ± 0,0073 | **0,9711** | **161 262** |
| Histogram Gradient Boosting | 0,9603 ± 0,0067 | 0,9693 | 166 340 |
| SVR | 0,9561 ± 0,0046 | 0,9634 | 175 353 |
| Gradient Boosting | 0,9547 ± 0,0066 | 0,9507 | 187 676 |
| Régression linéaire | 0,9529 ± 0,0056 | 0,9604 | 203 152 |
| Forêt aléatoire | 0,9315 ± 0,0158 | 0,9338 | 229 090 |
| kNN (normalisé) | 0,8965 ± 0,0064 | 0,9130 | 301 310 |
| Arbre de décision | 0,8609 ± 0,0165 | 0,8705 | 321 363 |

Justification : meilleur en validation croisée **et** sur le test, écart-type faible (stable), et les
contraintes de monotonie rendent son comportement explicable (surface +, âge −).

## 2. Entraîner sur tout le jeu ou découper ?

Les deux, à des moments différents :
1. **Pour choisir et évaluer** : découpage 75 % / 25 % (`random_state=42`, 1 500 / 500 lignes) et validation
   croisée 5 plis sur la partie apprentissage. Le test n'est jamais vu pendant l'entraînement : il mesure
   la généralisation.
2. **Pour la production** : une fois l'algorithme et ses réglages fixés, le modèle est réentraîné sur les
   **2 000 lignes** (`models/prod/meta.json`, `lignes_entrainement: 2000`). Sa performance annoncée reste
   celle mesurée **avant** cet entraînement final (CV 5 plis), pour ne pas tricher.

## 3. Données d'entrée, résultats, sorties

| | Contenu |
|---|---|
| Entrée brute | 12 colonnes : ville, quartier, type_bien, surface, chambres, score_quartier, âge, étage, jardin, parking, piscine, **prix** (cible) — `reports/dictionnaire_donnees.md` |
| Entrée du modèle | 25 variables : 8 numériques, 2 construites (surface/chambre, nombre d'équipements), 10 villes + 5 types en one-hot (`src/commun.py::construire`) |
| Cible | log(prix) — le modèle prédit un log, l'API renvoie exp() en DH |
| Sortie API | prix, fourchette basse/haute (P80 des erreurs), prix/m², **fiabilité** (exemples comparables), version du modèle, identifiant de requête |
| Sorties d'analyse | explication SHAP, diagnostic atouts/faiblesses, courbes « et si ? », rapport PDF |

## 4. Schéma Node-RED (automatisation)

```mermaid
flowchart LR
  subgraph Flux1["Flux 1 — Réentraîner d'un clic"]
    I1[inject<br/>bouton] --> H1[http request<br/>POST Prefect<br/>create_flow_run] --> C1[change<br/>résumé] --> D1[debug]
  end
  subgraph Flux2["Flux 2 — Surveiller le modèle servi"]
    I2[inject<br/>toutes les 10 s] --> H2[http request<br/>POST /invocations] --> S2{switch<br/>règles explicites}
    S2 --> D2[debug]
    CA[catch<br/>erreur du http request] --> C2[change<br/>horodatage ALERTE] --> D3[debug] & F2[write file<br/>alertes_tp07.log]
  end
```

Détail et preuves d'exécution : `reports/tp7_synthese.md`, export `nodered/flows.json`.

## 5. Comparer les modèles avec Orange

Voir le point 1 et `reports/orange/resultats_orange.md` (Test and Score : R², RMSE, MAE sur le test,
même découpage). Les workflows `.ows` sont dans `reports/orange/`.

## 6. AutoML : on ne compare pas FLAML et H2O

Chaque outil est confronté **au modèle de référence**, pas à l'autre (`reports/automl/automl_vs_reference.md`) :

| Outil | R² DH test | Écart à la référence (0,9711) | Contrainte de production |
|---|---:|---:|---|
| FLAML (TP5) | 0,9126 | −5,9 points | Python seul |
| H2O AutoML (TP6) | 0,9669 | −0,4 point | serveur Java 17 obligatoire |

Conclusion : l'AutoML sert d'étalon ; la référence reste meilleure et plus simple à servir.

## 7. Comment les entrées influencent la décision

`reports/explainabilite/influence_entrees.md` et `influence_entrees.png`.
Surface ≈ 82 % de l'importance, puis ville ≈ 10 %, type ≈ 3 %, âge ≈ 3 %, quartier ≈ 2 %.
Sur un appartement type à Casablanca (1,31 M DH) : +25 m² → **+32 %**, 20 ans de plus → **−15 %**,
quartier 7 → 4 → **−14 %**, piscine → **+12 %**. Dans l'application, chaque estimation affiche
ses propres facteurs (SHAP), un diagnostic atouts/faiblesses et une courbe « et si ? ».

## 8. CI / CD / CT

```mermaid
flowchart LR
  PUSH[push / PR] --> CI[CI : 26 tests API,<br/>YAML DVC + k8s,<br/>build front] 
  TAG[tag v*] --> CD[CD : images Docker<br/>API + front → GHCR] --> DEP[scripts/deployer.ps1<br/>rollout k8s + undo auto]
  CRON[lundi 6 h /<br/>données changées] --> CT[CT : dvc repro<br/>→ quality gate] --> REG[MLflow staging]
  DRIFT[/admin/drift<br/>PSI > 0,2/] -. déclenche .-> CT
```

| | Fichier | Rôle |
|---|---|---|
| CI | `.github/workflows/ci.yml` | tests à chaque push/PR, le code cassé ne fusionne pas |
| CD | `.github/workflows/cd.yml`, `scripts/deployer.ps1` | image versionnée par tag, déploiement progressif + retour arrière |
| CT | `.github/workflows/ct.yml`, Prefect cron | réentraînement planifié ou sur changement de données, bloqué par le quality gate ; dérive surveillée par `/admin/drift` |

Limite honnête : le CT GitHub exige un remote DVC accessible depuis Internet (secret `DVC_REMOTE_URL`) ;
le remote actuel est local, donc le CT effectif tourne en local via Prefect.

## 9. Nettoyage du dataset

`src/valider_donnees.py` (étape `valider` du pipeline DVC) et `reports/qualite_donnees.md` :

| Contrôle | Jeu versionné | Copie abîmée avant | Après `nettoyer()` |
|---|---:|---:|---:|
| Lignes | 2000 | 2025 | 1939 |
| Valeurs manquantes | 0 | 30 | 0 |
| Doublons | 0 | 24 | 0 |
| Ville inconnue | 0 | 10 | 0 |
| Hors bornes (prix ≤ 0, surface < 0) | 0 | 23 | 0 |

Le jeu simulé est propre par construction ; la copie abîmée prouve que la fonction de nettoyage unique
(réutilisée par l'entraînement, Orange et l'API) détecte et retire chaque type de défaut.
