"""TP11 - Flask VERSION 1 : le modele est DANS le site, seule verification = 'est-ce un nombre'.

Volontairement naive : une surface de -5 m2 passe et donne un prix absurde.
Lancer : python app_v1.py  -> http://localhost:5050
"""
from flask import Flask, render_template, request

from modele import CHAMPS_NUM, TYPES, VILLES, predire

app = Flask(__name__)
LIBELLES = [(c, c.replace("_", " ").capitalize()) for c in CHAMPS_NUM]
TEMOIN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
          "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


@app.route("/", methods=["GET", "POST"])
def index():
    valeurs, erreurs, resultat = dict(TEMOIN), [], None
    if request.method == "POST":
        valeurs = request.form.to_dict()
        bien = {"ville": valeurs.get("ville"), "type_bien": valeurs.get("type_bien")}
        for c in CHAMPS_NUM:
            try:
                bien[c] = float(valeurs.get(c, ""))       # seule verification
            except ValueError:
                erreurs.append(f"{c} : ce n'est pas un nombre")
        if not erreurs:
            resultat = predire(bien)
    return render_template("index.html", version="v1", villes=VILLES, types=TYPES,
                           champs=LIBELLES, valeurs=valeurs, erreurs=erreurs,
                           resultat=resultat,
                           note="Version 1 : seule verification 'est-ce un nombre'.")


if __name__ == "__main__":
    import os
    app.run(host="127.0.0.1", port=int(os.getenv("FLASK_PORT", "5050")), debug=False)
