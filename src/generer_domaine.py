"""Decrit le domaine d'entrainement du modele (donnees simulees) pour l'API.

Sert a trois fonctions de l'application, sans jamais exposer de ligne individuelle :
- l'indicateur de fiabilite (nombre d'exemples proches, bornes de surface/age) ;
- le profil type utilise par l'outil « Que puis-je viser avec mon budget ? » ;
- la reference statistique de la surveillance de derive (drift) cote administrateur.

Usage : python src/generer_domaine.py  ->  api/domaine_entrainement.json
"""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from src.commun import TYPES, VILLES, charger, nettoyer  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
SORTIE = RACINE / "api" / "domaine_entrainement.json"
NUM_DRIFT = ["surface", "chambres", "score_quartier", "age", "etage"]


def quantiles(s, qs=(0.05, 0.25, 0.5, 0.75, 0.95)):
    return {f"p{int(q * 100)}": float(np.quantile(s, q)) for q in qs} | {
        "min": float(s.min()), "max": float(s.max())}


def main():
    df = nettoyer(charger(str(RACINE / "data" / "brut" / "immobilier_simule.csv")))
    effectifs = {v: {t: int(((df.ville == v) & (df.type_bien == t)).sum()) for t in TYPES}
                 for v in VILLES}
    par_type = {}
    for t in TYPES:
        d = df[df.type_bien == t]
        par_type[t] = {
            "effectif": int(len(d)),
            "surface": quantiles(d.surface), "age": quantiles(d.age),
            "chambres": quantiles(d.chambres), "etage": quantiles(d.etage),
            "m2_par_chambre_median": float((d.surface / d.chambres.clip(lower=1)).median()),
            "taux_jardin": float(d.jardin.mean()), "taux_parking": float(d.parking.mean()),
            "taux_piscine": float(d.piscine.mean()),
        }
    m2 = df.prix / df.surface
    prix_m2 = {v: {"tous": float(m2[df.ville == v].median()),
                   **{t: float(m2[(df.ville == v) & (df.type_bien == t)].median())
                      for t in TYPES if ((df.ville == v) & (df.type_bien == t)).sum() >= 5}}
               for v in VILLES}
    reference = {}
    for c in NUM_DRIFT:
        bords = np.unique(np.quantile(df[c], np.linspace(0, 1, 11)))
        hist, _ = np.histogram(df[c], bins=bords)
        reference[c] = {"moyenne": float(df[c].mean()), "ecart_type": float(df[c].std()),
                        "bords": bords.tolist(), "proportions": (hist / hist.sum()).tolist()}
    reference["ville"] = {v: float((df.ville == v).mean()) for v in VILLES}
    reference["type_bien"] = {t: float((df.type_bien == t).mean()) for t in TYPES}
    sortie = {
        "nature": "simulee", "source": "data/brut/immobilier_simule.csv (DVC)",
        "lignes": int(len(df)), "effectifs_ville_type": effectifs,
        "par_type": par_type, "prix_m2_median": prix_m2, "reference_drift": reference,
        "avertissement": "Statistiques agregees du jeu simule ; aucune ligne individuelle.",
    }
    SORTIE.write_text(json.dumps(sortie, ensure_ascii=False, indent=1), encoding="utf-8")
    print("ecrit", SORTIE.relative_to(RACINE), "-", len(df), "lignes")


if __name__ == "__main__":
    main()
