"""Etape 0 du pipeline : controle qualite et nettoyage des donnees.

1. Audite le jeu versionne (valeurs manquantes, doublons, bornes, coherence metier).
2. Demontre le nettoyage sur une copie volontairement abimee (comme le defi 3 du TP2),
   car le jeu simule est propre par construction : on ne cache pas ce fait.
3. Echoue (code 1) si le jeu versionne viole une regle bloquante.

Usage : python src/valider_donnees.py   ->  reports/qualite_donnees.json et .md
"""
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))
from src.commun import NUM, TYPES, VILLES, charger, nettoyer  # noqa: E402

BORNES = {"surface": (10, 2000), "chambres": (1, 15), "score_quartier": (1, 10),
          "age": (0, 150), "etage": (0, 60), "jardin": (0, 1), "parking": (0, 1),
          "piscine": (0, 1), "prix": (1, None)}


def auditer(df):
    """Compte chaque type de defaut, sans rien modifier."""
    r = {"lignes": int(len(df)),
         "valeurs_manquantes": {c: int(n) for c, n in df.isna().sum().items() if n},
         "doublons": int(df.duplicated().sum()),
         "ville_inconnue": int((~df["ville"].isin(VILLES)).sum()),
         "type_inconnu": int((~df["type_bien"].isin(TYPES)).sum())}
    hors = {}
    for c, (mini, maxi) in BORNES.items():
        v = pd.to_numeric(df[c], errors="coerce")
        n = int(((v < mini) | ((v > maxi) if maxi is not None else False)).sum())
        if n:
            hors[c] = n
    r["hors_bornes"] = hors
    m2 = pd.to_numeric(df["prix"], errors="coerce") / pd.to_numeric(df["surface"], errors="coerce")
    q1, q3 = np.nanquantile(m2, [0.25, 0.75])
    r["prix_m2_extremes_iqr3"] = int(((m2 < q1 - 3 * (q3 - q1)) | (m2 > q3 + 3 * (q3 - q1))).sum())
    r["incoherences"] = {
        "etage_non_nul_maison_villa_riad": int(((df["type_bien"].isin(["maison", "villa", "riad"]))
                                                & (pd.to_numeric(df["etage"], errors="coerce") > 0)).sum()),
        "moins_de_9m2_par_chambre": int((pd.to_numeric(df["surface"], errors="coerce")
                                         / pd.to_numeric(df["chambres"], errors="coerce").clip(lower=1) < 9).sum()),
    }
    return r


def abimer(df, graine=7):
    """Copie corrompue pour la demonstration (jamais ecrite dans data/)."""
    rng = np.random.default_rng(graine)
    d = df.copy()
    d = pd.concat([d, d.sample(25, random_state=1)], ignore_index=True)          # doublons
    d.loc[rng.choice(len(d), 30, replace=False), "surface"] = np.nan              # manquants
    d.loc[rng.choice(len(d), 15, replace=False), "prix"] = 0                      # prix nul
    d.loc[rng.choice(len(d), 10, replace=False), "ville"] = "Atlantis"            # ville inconnue
    d.loc[rng.choice(len(d), 8, replace=False), "surface"] = -40                  # surface negative
    return d


def main():
    brut = charger(str(RACINE / "data" / "brut" / "immobilier_simule.csv"))
    audit_reel = auditer(brut)
    propre = nettoyer(brut)
    abime = abimer(brut)
    audit_abime = auditer(abime)
    nettoye = nettoyer(abime)
    audit_apres = auditer(nettoye)
    resultat = {
        "jeu_versionne": {"audit": audit_reel, "lignes_apres_nettoyage": int(len(propre))},
        "demonstration_copie_abimee": {"audit_avant": audit_abime,
                                       "lignes_apres_nettoyage": int(len(nettoye)),
                                       "audit_apres": audit_apres},
    }
    sortie = RACINE / "reports" / "qualite_donnees.json"
    sortie.write_text(json.dumps(resultat, ensure_ascii=False, indent=2), encoding="utf-8")

    l = ["# Qualité et nettoyage des données", "",
         "Généré par `src/valider_donnees.py` (étape `valider` du pipeline DVC).", "",
         "| Contrôle | Jeu versionné | Copie abîmée (avant) | Copie abîmée (après `nettoyer`) |",
         "|---|---:|---:|---:|"]
    def ligne(nom, f):
        l.append(f"| {nom} | {f(audit_reel)} | {f(audit_abime)} | {f(audit_apres)} |")
    ligne("Lignes", lambda a: a["lignes"])
    ligne("Valeurs manquantes", lambda a: sum(a["valeurs_manquantes"].values()))
    ligne("Doublons", lambda a: a["doublons"])
    ligne("Ville inconnue", lambda a: a["ville_inconnue"])
    ligne("Valeurs hors bornes", lambda a: sum(a["hors_bornes"].values()))
    ligne("Prix/m² extrêmes (3×IQR)", lambda a: a["prix_m2_extremes_iqr3"])
    ligne("Étage > 0 pour maison/villa/riad", lambda a: a["incoherences"]["etage_non_nul_maison_villa_riad"])
    l += ["", "Règles appliquées par `src/commun.py::nettoyer` (fonction unique, réutilisée par "
          "l'entraînement, Orange et l'API) : suppression des doublons, villes et types inconnus, "
          "surface ou prix ≤ 0, valeurs manquantes. La cible n'est jamais utilisée pour imputer.", "",
          "Le jeu versionné est simulé et propre par construction : la copie abîmée sert uniquement "
          "à prouver que le nettoyage fonctionne ; elle n'est jamais écrite dans `data/`."]
    (RACINE / "reports" / "qualite_donnees.md").write_text("\n".join(l) + "\n", encoding="utf-8")
    print("\n".join(l[4:12]))

    bloquant = (audit_reel["doublons"] or audit_reel["valeurs_manquantes"] or audit_reel["ville_inconnue"]
                or audit_reel["type_inconnu"] or audit_reel["hors_bornes"])
    if bloquant:
        print("VALIDATION ECHOUEE : le jeu versionne contient des defauts bloquants")
        sys.exit(1)
    print("validation OK :", audit_reel["lignes"], "lignes")


if __name__ == "__main__":
    main()
