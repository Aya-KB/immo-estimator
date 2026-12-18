"""TP11 - Flask VERSION 2 : memes bornes que l'API FastAPI (/v1/estimate).

Le modele reste dans le site, mais chaque champ est controle (type + bornes + listes
fermees) avant toute prediction. Lancer : python app.py -> http://localhost:5050
"""
from flask import Flask, jsonify, render_template, request

from modele import CHAMPS_NUM, TYPES, VILLES, predire

app = Flask(__name__)
LIBELLES = [(c, c.replace("_", " ").capitalize()) for c in CHAMPS_NUM]
TEMOIN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
          "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}
# (type, min, max) : identiques au schema pydantic Bien de api/main.py
BORNES = {"surface": (float, 10, 2000), "chambres": (int, 1, 15),
          "score_quartier": (int, 1, 10), "age": (int, 0, 150), "etage": (int, 0, 60),
          "jardin": (int, 0, 1), "parking": (int, 0, 1), "piscine": (int, 0, 1)}


def valider(donnees: dict):
    bien, erreurs = {}, []
    if donnees.get("ville") not in VILLES:
        erreurs.append("ville : valeur inconnue")
    if donnees.get("type_bien") not in TYPES:
        erreurs.append("type_bien : valeur inconnue")
    bien["ville"], bien["type_bien"] = donnees.get("ville"), donnees.get("type_bien")
    for c, (typ, lo, hi) in BORNES.items():
        brut = str(donnees.get(c, "")).strip()
        try:
            v = float(brut)
        except ValueError:
            erreurs.append(f"{c} : nombre attendu")
            continue
        if typ is int and v != int(v):
            erreurs.append(f"{c} : nombre entier attendu")
            continue
        if not lo <= v <= hi:
            erreurs.append(f"{c} : doit etre entre {lo} et {hi}")
            continue
        bien[c] = typ(v)
    return bien, erreurs


@app.route("/", methods=["GET", "POST"])
def index():
    valeurs, erreurs, resultat = dict(TEMOIN), [], None
    if request.method == "POST":
        valeurs = request.form.to_dict()
        bien, erreurs = valider(valeurs)
        if not erreurs:
            resultat = predire(bien)
    return render_template("index.html", version="v2", villes=VILLES, types=TYPES,
                           champs=LIBELLES, valeurs=valeurs, erreurs=erreurs,
                           resultat=resultat,
                           note="Version 2 : memes bornes que l'API FastAPI.")


@app.post("/api/estimate")
def api_estimate():
    """Variante JSON : 422 si donnees invalides (comme l'API)."""
    bien, erreurs = valider(request.get_json(silent=True) or {})
    if erreurs:
        return jsonify({"erreurs": erreurs}), 422
    return jsonify(predire(bien))


if __name__ == "__main__":
    import os
    app.run(host="127.0.0.1", port=int(os.getenv("FLASK_PORT", "5050")), debug=False)
