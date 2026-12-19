"""TP08 etape 13 : expliquer le modele de la plateforme AutoML H2O (TP06).

Reutilise le meilleur modele H2O sauvegarde (GBM, base d'arbres : contributions SHAP natives).
H2O renvoie les contributions dans l'unite de la cible, ici log(prix), avec un terme constant
BiasTerm : BiasTerm + somme des contributions = prediction (en log), exp() donne le prix en DH.

Usage : python src/h2o_xai.py  ->  reports/explainabilite/h2o_xai.md et h2o_shap.png
"""
import sys
from pathlib import Path

import h2o
import matplotlib
import numpy as np
import pandas as pd

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import shap  # noqa: E402

RACINE = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RACINE))
from src.commun import construire  # noqa: E402

SORTIE = RACINE / "reports" / "explainabilite"
MODELE = RACINE / "models" / "automl" / "h2o" / "GBM_2_AutoML_1_20261212_233815"
BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


def main():
    h2o.init(ip="127.0.0.1", nthreads=2, max_mem_size="1G", strict_version_check=False,
             log_level="WARN", enable_assertions=False)
    h2o.no_progress()
    modele = h2o.load_model(str(MODELE))
    te = pd.read_csv(RACINE / "data" / "prepare" / "test.csv")
    colonnes = [c for c in te.columns if c != "log_prix"]

    vi = modele.varimp(use_pandas=True)[["variable", "scaled_importance", "percentage"]]

    X, _ = construire(pd.DataFrame([BIEN]))
    cas = h2o.H2OFrame(X[colonnes])
    contrib = modele.predict_contributions(cas).as_data_frame().iloc[0]
    pred_log = float(modele.predict(cas).as_data_frame().iloc[0, 0])
    somme = float(contrib.sum())                       # BiasTerm + contributions
    principales = contrib.drop("BiasTerm").sort_values(key=np.abs, ascending=False).head(6)

    hte = h2o.H2OFrame(te[colonnes])
    c = modele.predict_contributions(hte).as_data_frame()
    e = shap.Explanation(values=c[colonnes].values, base_values=c["BiasTerm"].values,
                         data=te[colonnes].values, feature_names=colonnes)
    shap.plots.beeswarm(e, max_display=10, show=False)
    plt.savefig(SORTIE / "h2o_shap.png", dpi=110, bbox_inches="tight")

    l = ["# TP08 — Explication du modèle H2O AutoML (étape 13)", "",
         f"Modèle expliqué : `{MODELE.name}` (meilleur modèle à base d'arbres de l'AutoML du TP06).",
         "H2O fournit des contributions SHAP natives, en **log(prix)**, avec un terme constant `BiasTerm`.", "",
         "## Importance des variables (H2O `varimp`)", "", "| Variable | Importance relative | Part |", "|---|---:|---:|"]
    l += [f"| {r.variable} | {r.scaled_importance:.3f} | {100 * r.percentage:.1f} % |" for r in vi.head(8).itertuples()]
    l += ["", "## Bien témoin (appartement, Casablanca, 95 m²)", "", "| Contribution | Log-prix |", "|---|---:|",
          f"| BiasTerm (moyenne du modèle) | {contrib['BiasTerm']:+.3f} |"]
    l += [f"| {k} | {v:+.3f} |" for k, v in principales.items()]
    l += ["", f"Vérification : BiasTerm + somme des contributions = **{somme:.4f}**, "
          f"prédiction H2O = **{pred_log:.4f}** (log), soit **{np.exp(pred_log):,.0f} DH**.".replace(",", " "),
          "", "Graphique : `h2o_shap.png` (beeswarm des contributions H2O sur les 500 biens de test).", "",
          "Lecture : comme pour le modèle de production (SHAP Python) et Orange, la **surface** domine, "
          "suivie de la localisation et de l'âge. Trois outils différents donnent le même diagnostic.",
          "", "Note : on n'utilise pas `shap_summary_plot()` d'H2O (incompatible avec numpy 2) ; les contributions "
          "sont récupérées par `predict_contributions` et tracées avec la bibliothèque SHAP."]
    (SORTIE / "h2o_xai.md").write_text("\n".join(l) + "\n", encoding="utf-8")
    print(f"somme {somme:.4f} | prediction {pred_log:.4f} | prix {np.exp(pred_log):.0f} DH")
    print(vi.head(5).to_string(index=False))
    h2o.cluster().shutdown()


if __name__ == "__main__":
    main()
