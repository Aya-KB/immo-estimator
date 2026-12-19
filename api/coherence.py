"""Controle de coherence des caracteristiques saisies pour un bien."""


def verifier_coherence(b, dom=None):
    """Liste d'alertes {niveau, titre, message} ; vide si la saisie est plausible."""
    a = []
    t, s, ch = b["type_bien"], b["surface"], max(1, b["chambres"])

    def ajoute(niveau, titre, message):
        a.append({"niveau": niveau, "titre": titre, "message": message})

    if s / ch < 9:
        ajoute("danger", "Surface par chambre trop faible",
               f"{s} m² pour {ch} chambres laisse moins de 9 m² par chambre, séjour et cuisine compris.")
    if t == "studio" and ch > 1:
        ajoute("attention", "Studio avec plusieurs chambres",
               "Un studio compte en principe une seule pièce principale : vérifiez le type de bien.")
    if t == "studio" and s > 60:
        ajoute("attention", "Studio très grand", f"{s} m² est inhabituel pour un studio : s'agit-il d'un appartement ?")
    if t in ("villa", "maison", "riad") and b.get("etage", 0) > 2:
        ajoute("attention", "Étage inhabituel", f"Un(e) {t} au {b['etage']}e étage est inhabituel : l'étage concerne surtout les appartements.")
    if t in ("appartement", "studio") and b.get("jardin") and b.get("etage", 0) > 1:
        ajoute("attention", "Jardin en étage", "Un jardin privatif est rare au-dessus du premier étage : s'agit-il d'une terrasse ?")
    if t in ("appartement", "studio") and b.get("piscine"):
        ajoute("info", "Piscine en appartement", "Une piscine privative est rare en appartement ; une piscine de résidence n'a pas le même effet sur le prix.")
    if t == "villa" and s < 100:
        ajoute("attention", "Villa de petite surface", f"{s} m² est très petit pour une villa.")
    if dom:
        ps = dom["par_type"][t]["surface"]
        if s > ps["max"] * 1.2 or s < ps["min"] * 0.8:
            ajoute("info", "Hors des données d'entraînement",
                   f"Le modèle a appris sur des {t}s de {ps['min']:.0f} à {ps['max']:.0f} m² : l'estimation est moins fiable.")
    return a
