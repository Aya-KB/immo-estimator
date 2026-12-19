"""Calculateurs financiers de l'application (source unique).

Les pages, le copilote, le planificateur et les alertes utilisent ces fonctions :
aucun montant affiche a l'utilisateur n'est invente ni calcule ailleurs.
Les taux sont des reperes usuels au Maroc, modifiables, jamais une offre.
"""
from math import ceil

TAUX_FRAIS = {"enregistrement": 4.0, "conservation": 1.5, "notaire": 1.0, "agence": 0.0,
              "hypotheque": 1.5, "dossier": 0.5}
FRAIS_FIXES = {"certificat": 200, "divers": 2500}
SEUIL_ENDETTEMENT = 40.0          # repere usuel des banques marocaines
SEUIL_VIGILANCE = 33.0


def mensualite(capital, taux_annuel, annees):
    n = max(1, int(round(annees * 12)))
    r = max(0.0, taux_annuel) / 1200
    if capital <= 0:
        return 0.0
    return capital / n if r == 0 else capital * r / (1 - (1 + r) ** -n)


def capital_empruntable(mensualite_max, taux_annuel, annees):
    n = max(1, int(round(annees * 12)))
    r = max(0.0, taux_annuel) / 1200
    if mensualite_max <= 0:
        return 0.0
    return mensualite_max * n if r == 0 else mensualite_max * (1 - (1 + r) ** -n) / r


def frais_achat(prix, emprunt=0.0, taux=None, divers=None):
    """Postes de frais d'une acquisition : liste [(libelle, montant)] et total."""
    t = {**TAUX_FRAIS, **(taux or {})}
    divers = FRAIS_FIXES["divers"] if divers is None else divers
    postes = [
        ("Droits d'enregistrement", prix * t["enregistrement"] / 100),
        ("Conservation foncière", prix * t["conservation"] / 100 + FRAIS_FIXES["certificat"]),
        ("Honoraires du notaire (TVA 10 % incluse)", prix * t["notaire"] / 100 * 1.1),
        ("Frais divers d'acte", divers),
        ("Commission d'agence", prix * t["agence"] / 100),
        ("Garantie hypothécaire", emprunt * t["hypotheque"] / 100),
        ("Frais de dossier bancaire", emprunt * t["dossier"] / 100),
    ]
    postes = [{"libelle": l, "montant": int(round(v))} for l, v in postes if v > 0]
    total = sum(p["montant"] for p in postes)
    return {"postes": postes, "total": total, "pct_prix": round(100 * total / prix, 1) if prix else 0.0,
            "taux": t}


def _coefficients(taux=None, divers=None):
    """frais(prix, E) = a*prix + b*E + c  (lineaire, pour resoudre les budgets)."""
    t = {**TAUX_FRAIS, **(taux or {})}
    a = (t["enregistrement"] + t["conservation"] + t["notaire"] * 1.1 + t["agence"]) / 100
    b = (t["hypotheque"] + t["dossier"]) / 100
    c = FRAIS_FIXES["certificat"] + (FRAIS_FIXES["divers"] if divers is None else divers)
    return a, b, c


def emprunt_necessaire(prix, apport, taux=None):
    """Montant a emprunter pour payer prix + frais avec cet apport (les frais du pret inclus)."""
    a, b, c = _coefficients(taux)
    besoin = prix * (1 + a) + c - apport
    return max(0.0, besoin / (1 - b)) if besoin > 0 else 0.0


def prix_max_comptant(budget, taux=None):
    """Prix hors frais payable avec un budget total, sans credit."""
    a, _, c = _coefficients(taux)
    return max(0.0, (budget - c) / (1 + a))


def prix_max_avec_credit(apport, capital_max, taux=None):
    """Plus haut prix tel que l'emprunt necessaire reste dans la capacite d'emprunt."""
    a, b, c = _coefficients(taux)
    # E = (prix(1+a) + c - apport) / (1-b) <= capital_max
    return max(0.0, (capital_max * (1 - b) + apport - c) / (1 + a))


def diagnostic_capacite(revenu, charges, apport, annees, taux_annuel, prix_vise=None):
    """Diagnostic de capacite d'achat : capacite d'emprunt, budget, endettement, alertes."""
    revenu, charges, apport = max(0.0, revenu), max(0.0, charges), max(0.0, apport)
    mens_max = max(0.0, revenu * SEUIL_ENDETTEMENT / 100 - charges)
    capital = capital_empruntable(mens_max, taux_annuel, annees)
    prix_max = prix_max_avec_credit(apport, capital)
    emprunt_max_prix = emprunt_necessaire(prix_max, apport)
    frais_max = frais_achat(prix_max, emprunt_max_prix)
    apport_conseille = int(round(frais_max["total"] + 0.10 * prix_max, -3))

    res = {
        "entrees": {"revenu": revenu, "charges": charges, "apport": apport, "annees": annees,
                    "taux": taux_annuel, "prix_vise": prix_vise},
        "mensualite_max": int(round(mens_max)),
        "capacite_emprunt": int(round(capital, -3)),
        "budget_total": int(round(capital + apport, -3)),
        "prix_accessible": int(round(prix_max, -3)),
        "frais_au_prix_accessible": frais_max["total"],
        "apport_conseille": apport_conseille,
        "endettement_actuel_pct": round(100 * charges / revenu, 1) if revenu else None,
        "scenario": None, "alertes": [], "durees": [],
    }
    # comparaison de durees (aide au choix)
    for d in sorted({15, 20, 25, int(annees)}):
        if 5 <= d <= 30:
            cap = capital_empruntable(mens_max, taux_annuel, d)
            res["durees"].append({"annees": d, "capacite_emprunt": int(round(cap, -3)),
                                  "prix_accessible": int(round(prix_max_avec_credit(apport, cap), -3)),
                                  "cout_interets": int(round(mens_max * d * 12 - cap, -3)) if cap else 0})

    alertes = res["alertes"]
    if revenu <= 0:
        alertes.append(_alerte("danger", "Revenus manquants",
                               "Sans revenu mensuel, aucune capacité d'emprunt ne peut être calculée."))
        return res
    if mens_max <= 0:
        alertes.append(_alerte("danger", "Charges trop élevées",
                               "Vos charges atteignent déjà le repère de 40 % de vos revenus : "
                               "un nouveau crédit serait très difficile à obtenir."))
    elif res["endettement_actuel_pct"] and res["endettement_actuel_pct"] >= 20:
        alertes.append(_alerte("attention", "Charges importantes",
                               f"Vos crédits en cours représentent déjà {res['endettement_actuel_pct']} % "
                               "de vos revenus, ce qui réduit votre capacité d'emprunt."))

    if prix_vise:
        emprunt = emprunt_necessaire(prix_vise, apport)
        mens = mensualite(emprunt, taux_annuel, annees)
        endet = 100 * (mens + charges) / revenu
        frais = frais_achat(prix_vise, emprunt)
        res["scenario"] = {"prix": prix_vise, "frais": frais, "emprunt": int(round(emprunt, -3)),
                           "mensualite": int(round(mens)), "endettement_pct": round(endet, 1),
                           "cout_total": int(round(prix_vise + frais["total"])),
                           "ecart_budget": int(round(prix_max - prix_vise, -3))}
        if endet > SEUIL_ENDETTEMENT:
            alertes.append(_alerte("danger", "Mensualité trop lourde",
                                   f"Votre mensualité représente une part importante de vos revenus : "
                                   f"{endet:.1f} % d'endettement, au-delà du repère de 40 %."))
        elif endet > SEUIL_VIGILANCE:
            alertes.append(_alerte("attention", "Endettement élevé",
                                   f"Votre mensualité représente une part importante de vos revenus ({endet:.1f} %). "
                                   "C'est possible, mais il reste peu de marge pour les imprévus."))
        if apport < frais["total"]:
            alertes.append(_alerte("danger", "Apport insuffisant",
                                   f"Votre apport personnel est insuffisant pour ce scénario : les frais "
                                   f"d'acquisition atteignent {_f(frais['total'])} DH et sont en général payés "
                                   "sans crédit."))
        elif apport < frais["total"] + 0.10 * prix_vise:
            alertes.append(_alerte("attention", "Apport juste",
                                   "Votre apport couvre les frais mais peu ou pas les 10 % du prix "
                                   "que de nombreuses banques demandent."))
        if prix_vise > prix_max:
            meilleure = max(res["durees"], key=lambda d: d["prix_accessible"])
            texte = f"Le prix visé dépasse le budget accessible de {_f(prix_vise - prix_max)} DH."
            if meilleure["annees"] != annees and meilleure["prix_accessible"] > prix_max:
                texte += (f" Essayez une durée de crédit différente : sur {meilleure['annees']} ans, le budget "
                          f"accessible monte à {_f(meilleure['prix_accessible'])} DH.")
            alertes.append(_alerte("danger", "Budget dépassé", texte))
    elif apport < frais_max["total"]:
        alertes.append(_alerte("attention", "Apport à renforcer",
                               "Votre apport ne couvre pas les frais d'acquisition au budget maximal : "
                               f"prévoyez au moins {_f(frais_max['total'])} DH."))
    if annees > 25:
        alertes.append(_alerte("info", "Durée longue",
                               "Au-delà de 25 ans, le coût des intérêts augmente fortement : comparez les durées."))
    if not alertes:
        alertes.append(_alerte("ok", "Projet équilibré",
                               "Votre scénario reste dans les repères usuels d'endettement et d'apport."))
    return res


def _f(n):
    return f"{int(round(n)):,}".replace(",", " ")


def _alerte(niveau, titre, message):
    return {"niveau": niveau, "titre": titre, "message": message}


def chambres_pour_foyer(adultes=2, enfants=0, famille=False):
    """Nombre de chambres conseille : une pour les parents, une pour deux enfants au plus."""
    if enfants:
        return 1 + ceil(enfants / 2) if enfants > 2 else 1 + enfants
    return 3 if famille else (2 if adultes >= 2 else 1)
