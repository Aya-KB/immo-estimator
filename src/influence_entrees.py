"""Comment chaque entree influence l'estimation (support de presentation).

1. Importance par permutation regroupee par variable metier (ville = somme des colonnes one-hot).
2. Effet marginal sur un bien type : on fait varier une entree a la fois.
Sorties : reports/explainabilite/influence_entrees.png et influence_entrees.md
"""
import sys
from pathlib import Path

import joblib
import matplotlib
import numpy as np
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))
from src.commun import construire  # noqa: E402

SORTIE = RACINE / "reports" / "explainabilite"
BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}
GROUPES = {"Surface": ["surface", "surface_par_chambre"], "Ville": "ville_", "Type de bien": "type_",
           "Âge": ["age"], "Indice de quartier": ["score_quartier"],
           "Équipements": ["jardin", "parking", "piscine", "equipements"],
           "Chambres": ["chambres"], "Étage": ["etage"]}


def main():
    imp = pd.read_csv(SORTIE / "importance_permutation.csv")
    regroupe = {}
    for nom, motif in GROUPES.items():
        masque = imp.variable.str.startswith(motif) if isinstance(motif, str) else imp.variable.isin(motif)
        regroupe[nom] = float(imp.loc[masque, "importance_r2_moyenne"].sum())
    regroupe = pd.Series(regroupe).sort_values()
    part = regroupe / regroupe.sum() * 100

    modele = joblib.load(RACINE / "models" / "prod" / "model.pkl")
    prix = lambda biens: np.exp(modele.predict(construire(pd.DataFrame(biens))[0]))  # noqa: E731
    base = float(prix([BIEN])[0])
    effets = {"Surface 95 → 120 m²": {"surface": 120}, "Âge 10 → 30 ans": {"age": 30},
              "Quartier 7 → 4": {"score_quartier": 4}, "Ajout d'une piscine": {"piscine": 1},
              "Sans parking": {"parking": 0}, "Rabat au lieu de Casablanca": {"ville": "Rabat"},
              "Marrakech au lieu de Casablanca": {"ville": "Marrakech"}, "Étage 3 → 8": {"etage": 8}}
    var = {k: 100 * (float(prix([{**BIEN, **v}])[0]) - base) / base for k, v in effets.items()}
    var = pd.Series(var).sort_values()

    fig, ax = plt.subplots(1, 2, figsize=(13, 4.8))
    ax[0].barh(part.index, part.values, color="#4338ca")
    ax[0].set_xlabel("part de l'importance (%)"); ax[0].set_title("Poids global des entrées (permutation)")
    for i, v in enumerate(part.values):
        ax[0].text(v + 0.5, i, f"{v:.1f} %", va="center", fontsize=9)
    ax[1].barh(var.index, var.values, color=["#e11d48" if v < 0 else "#059669" for v in var.values])
    ax[1].axvline(0, color="#334155", lw=0.8)
    ax[1].set_xlabel("variation de l'estimation (%)")
    ax[1].set_title(f"Effet d'un changement sur un bien type ({base / 1e6:.2f} M DH)")
    plt.tight_layout(); plt.savefig(SORTIE / "influence_entrees.png", dpi=130)

    l = ["# Comment les entrées influencent l'estimation", "",
         "Sources : importance par permutation sur le jeu de test (`importance_permutation.csv`) et "
         "modèle de production `models/prod/model.pkl`. Figure : `influence_entrees.png`.", "",
         "## 1. Poids global de chaque entrée", "", "| Entrée | Part de l'importance |", "|---|---:|"]
    l += [f"| {k} | {v:.1f} % |" for k, v in part.sort_values(ascending=False).items()]
    l += ["", f"## 2. Effet d'un changement sur un bien type ({base:,.0f} DH)".replace(",", " "), "",
          "Appartement à Casablanca, 95 m², 3 chambres, 10 ans, indice de quartier 7, 3e étage, avec parking.", "",
          "| Changement | Variation de l'estimation |", "|---|---:|"]
    l += [f"| {k} | {v:+.1f} % |" for k, v in var.sort_values().items()]
    l += ["", "## Lecture pour la décision", "",
          f"- La **surface** porte à elle seule {part['Surface']:.0f} % de l'importance : c'est la première "
          "information à vérifier lors d'une visite, car une erreur de saisie déplace fortement le repère.",
          "- **Ville, âge et indice de quartier** viennent ensuite : à surface égale, ils expliquent l'essentiel des écarts.",
          "- **Global et local diffèrent** : les équipements pèsent peu au global parce qu'ils sont rares "
          "dans les données, mais pour un bien donné une piscine ou un parking déplace nettement le repère "
          "(tableau 2). L'étage et le nombre de chambres restent secondaires.",
          "- Les contraintes de monotonie garantissent un sens cohérent : plus de surface ne baisse pas le "
          "prix (hors creux local documenté), un bien plus ancien ne le monte pas.",
          "- Ces effets décrivent le modèle entraîné sur des **données simulées**, pas le marché réel."]
    (SORTIE / "influence_entrees.md").write_text("\n".join(l) + "\n", encoding="utf-8")
    print(part.round(1).to_dict()); print(var.round(1).to_dict())


if __name__ == "__main__":
    main()
