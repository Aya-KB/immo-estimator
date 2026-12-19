"""Assistant personnel d'achat : comprend un projet ecrit en francais, puis l'analyse
avec les calculateurs de l'application (calculs.py) et le modele de prix.

Aucun chiffre n'est invente : chaque montant vient d'une fonction de calcul
ou d'une prediction du modele, et la reponse indique ses hypotheses.
"""
import re
import unicodedata

from api import calculs

VILLES_ALIAS = {
    "casablanca": "Casablanca", "casa": "Casablanca", "rabat": "Rabat", "marrakech": "Marrakech",
    "marrakesh": "Marrakech", "tanger": "Tanger", "tangier": "Tanger", "agadir": "Agadir",
    "fes": "Fes", "fez": "Fes", "meknes": "Meknes", "oujda": "Oujda", "kenitra": "Kenitra",
    "el jadida": "El Jadida", "eljadida": "El Jadida", "jadida": "El Jadida",
}
TYPES_ALIAS = {"appartement": "appartement", "appart": "appartement", "studio": "studio",
               "villa": "villa", "maison": "maison", "riad": "riad", "duplex": "appartement"}
NOMBRES = {"un": 1, "une": 1, "deux": 2, "trois": 3, "quatre": 4, "cinq": 5, "six": 6}


def normaliser(t):
    t = unicodedata.normalize("NFD", t.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn").replace("’", "'")


_MONTANT = re.compile(
    r"(\d{1,3}(?:[ .\u202f\u00a0]\d{3})+|\d+(?:[.,]\d+)?)\s*"
    r"(millions?|million|mdh|m\b|k\b|mille)?\s*(dh|dhs|mad|dirhams?)?", re.I)


def _montants(texte):
    """[(valeur, debut, fin)] des montants ecrits en chiffres (900 000 DH, 1,2 million, 15k...)."""
    trouves = []
    for m in _MONTANT.finditer(texte):
        brut, unite, devise = m.group(1), (m.group(2) or "").lower(), m.group(3)
        if re.fullmatch(r"\d{1,3}(?:[ .\u202f\u00a0]\d{3})+", brut):
            v = float(re.sub(r"[ .\u202f\u00a0]", "", brut))
        else:
            v = float(brut.replace(",", "."))
        if unite.startswith("million") or unite in ("mdh", "m"):
            v *= 1_000_000
        elif unite in ("k", "mille"):
            v *= 1_000
        suite = texte[m.end():m.end() + 6]
        if re.match(r"\s*(m2|m²|metres|ans?\b|%|chambres?|pieces?|enfants?)", suite) or "%" in brut:
            continue
        if v >= 1000 and (devise or unite or v >= 10_000):
            trouves.append((v, m.start(), m.end()))
    return trouves


def extraire_projet(message):
    """Criteres d'achat reconnus dans un message ; seules les cles trouvees sont renvoyees."""
    t = normaliser(message)
    p = {}
    for alias, ville in sorted(VILLES_ALIAS.items(), key=lambda x: -len(x[0])):
        if re.search(r"\b" + alias + r"\b", t):
            p["ville"] = ville
            break
    for alias, typ in TYPES_ALIAS.items():
        if re.search(r"\b" + alias + r"s?\b", t):
            p["type_bien"] = typ
            break
    for v, debut, fin in _montants(t):
        avant = re.split(r"[,;:!?]|\. | et | mais ", t[max(0, debut - 40):debut])[-1]   # meme proposition
        apres = re.split(r"[,;:!?]|\. | et ", t[fin:fin + 18])[0]
        mensuel = re.search(r"par mois|/ ?mois|mensuel", apres) or re.search(r"salaire|revenu|gagn", avant[-25:])
        if re.search(r"apport", avant[-25:]):
            cle = "apport"
        elif re.search(r"credit en cours|charges?|rembours|loyer", avant[-30:]):
            cle = "charges"
        elif mensuel:
            cle = "revenu"
        else:
            cle = "budget"
        p.setdefault(cle, v)
    m = re.search(r"(\d{2,4})\s*(?:m2|m²|metres? carres)", t)
    if m:
        p["surface"] = int(m.group(1))
    m = re.search(r"(\d|" + "|".join(NOMBRES) + r")\s*(?:chambres?|pieces?)", t)
    if m:
        p["chambres"] = int(NOMBRES.get(m.group(1), m.group(1) if m.group(1).isdigit() else 0))
    m = re.search(r"(\d|" + "|".join(NOMBRES) + r")\s*enfants?", t)
    if m:
        p["enfants"] = int(NOMBRES.get(m.group(1), m.group(1) if m.group(1).isdigit() else 0))
    if re.search(r"\bfamille|enfants?|mes enfants|ma femme|mon mari|epouse", t):
        p["famille"] = True
    if re.search(r"habiter|y vivre|residence principale|pour vivre|m'installer|nous installer|loger", t):
        p["usage"] = "habiter"
    elif re.search(r"investi|louer|location|rendement|rentab", t):
        p["usage"] = "investir"
    m = re.search(r"(?:sur|en|duree de)\s*(\d{1,2})\s*ans", t)
    if m and 5 <= int(m.group(1)) <= 30:
        p["annees"] = int(m.group(1))
    m = re.search(r"(\d{1,2}(?:[.,]\d{1,2})?)\s*%", t)
    if m and 0 < float(m.group(1).replace(",", ".")) < 15:
        p["taux"] = float(m.group(1).replace(",", "."))
    if re.search(r"haut standing|prestige|luxe|quartier (?:chic|huppe|prise)", t):
        p["standing"] = 9
    elif re.search(r"bon quartier|quartier calme|quartier recherche|residence fermee", t):
        p["standing"] = 7
    elif re.search(r"quartier populaire|petit budget|economique", t):
        p["standing"] = 3
    if re.search(r"\bneuf\b|nouvelle construction", t):
        p["age"] = 1
    elif re.search(r"\bancien\b|a renover", t):
        p["age"] = 30
    if re.search(r"parking|garage", t):
        p["parking"] = 1
    return p


def ressemble_a_un_projet(message, projet_existant=None):
    """Vrai si le message decrit (ou modifie) un projet d'achat plutot qu'une question generale."""
    t = normaliser(message)
    p = extraire_projet(message)
    question_generale = re.search(r"^(qu|quel|quelle|quels|comment|pourquoi|c'est quoi|est-ce que)\b", t.strip())
    if any(k in p for k in ("budget", "revenu", "apport")) and ("ville" in p or "type_bien" in p
                                                               or re.search(r"achet|acquer|acqui", t)):
        return True
    if projet_existant and p and not question_generale:
        return True                       # « et a Kenitra ? », « avec 1,2 million ? »
    return bool(projet_existant and re.search(r"\bet (?:si|a|avec|pour)\b", t) and p)


def fusionner(ancien, nouveau):
    projet = dict(ancien or {})
    projet.update(nouveau)
    return projet


def _fmt(n):
    return f"{int(round(n)):,}".replace(",", " ")


def analyser(projet, predire, domaine):
    """Analyse complete d'un projet. predire(biens)->prix ; domaine()->repere d'entrainement."""
    dom = domaine()
    ville = projet.get("ville")
    type_bien = projet.get("type_bien") or "appartement"
    standing = int(projet.get("standing", 5))
    age = int(projet.get("age", 10))
    pt = dom["par_type"][type_bien]
    m2_ch = pt["m2_par_chambre_median"]
    hypotheses, alertes = [], []

    if "chambres" in projet:
        chambres = int(projet["chambres"])
    else:
        chambres = calculs.chambres_pour_foyer(enfants=projet.get("enfants", 0),
                                              famille=projet.get("famille", False))
        if type_bien == "studio":
            chambres = 1
        hypotheses.append(f"{chambres} chambre(s) conseillée(s) pour "
                          + ("votre famille" if projet.get("famille") or projet.get("enfants") else "votre foyer"))
    surface_cible = int(projet.get("surface") or max(pt["surface"]["p5"], round(chambres * m2_ch / 5) * 5))
    if "surface" not in projet:
        hypotheses.append(f"environ {surface_cible} m² pour {chambres} chambre(s), "
                          f"d'après la surface médiane par chambre des {type_bien}s du jeu de données")
    if "standing" not in projet:
        hypotheses.append("quartier de standing moyen (5/10)")
    if "age" not in projet:
        hypotheses.append("bien d'une dizaine d'années")

    # 1. budget : comptant ou avec credit
    budget = projet.get("budget")
    revenu = projet.get("revenu")
    annees, taux = projet.get("annees", 20), projet.get("taux", 4.5)
    capacite = None
    if revenu:
        apport = projet.get("apport", budget or 0)
        capacite = calculs.diagnostic_capacite(revenu, projet.get("charges", 0), apport, annees, taux)
        prix_max = capacite["prix_accessible"]
        mode = "credit"
        hypotheses.append(f"crédit sur {annees} ans à {str(taux).replace('.', ',')} % (taux hypothétique), "
                          f"apport de {_fmt(apport)} DH")
    elif budget:
        prix_max = calculs.prix_max_comptant(budget)
        mode = "comptant"
        hypotheses.append(f"les {_fmt(budget)} DH sont votre budget total, frais d'acquisition compris, sans crédit")
    else:
        prix_max, mode = None, None
    if prix_max is not None:
        prix_max = int(round(prix_max, -3))

    frais = None
    if prix_max:
        emprunt = calculs.emprunt_necessaire(prix_max, projet.get("apport", budget or 0)) if capacite else 0
        frais = calculs.frais_achat(prix_max, emprunt)

    # 2. ce que le modele dit du bien vise et de la surface accessible
    def bien(v, s, ch=None):
        return {"ville": v, "type_bien": type_bien, "surface": s, "chambres": ch or int(min(8, max(1, round(s / m2_ch)))),
                "score_quartier": standing, "age": age,
                "etage": 2 if type_bien in ("appartement", "studio") else 0,
                "jardin": int(pt["taux_jardin"] >= .5), "parking": int(projet.get("parking", pt["taux_parking"] >= .5)),
                "piscine": int(pt["taux_piscine"] >= .5)}

    villes = [ville] if ville else []
    autres = [v for v in dom["effectifs_ville_type"] if v != ville]
    surfaces = list(range(15, int(min(2000, pt["surface"]["max"] * 1.3)) + 1, 5))
    lots = [bien(v, surface_cible, chambres) for v in villes + autres]
    grille = [bien(v, s) for v in villes + autres for s in surfaces]
    prix = list(predire(lots + grille))
    prix_cible = {v: prix[i] for i, v in enumerate(villes + autres)}
    prix_grille = prix[len(lots):]

    def surface_max(i_ville):
        bloc = prix_grille[i_ville * len(surfaces):(i_ville + 1) * len(surfaces)]
        ok = [k for k, p in enumerate(bloc) if prix_max is not None and p <= prix_max]
        return (surfaces[max(ok)], bloc[max(ok)]) if ok else (None, bloc[0])

    resultat_ville = None
    if ville:
        s_max, p_s = surface_max(0)
        p_c = prix_cible[ville]
        resultat_ville = {
            "ville": ville, "prix_bien_cible": int(round(p_c, -3)), "surface_cible": surface_cible,
            "chambres_cible": chambres, "prix_m2": int(round(p_c / surface_cible)),
            "surface_accessible": s_max,
            "chambres_accessibles": int(max(1, round(s_max / m2_ch))) if s_max else 0,
            "exemples_comparables": dom["effectifs_ville_type"][ville][type_bien],
            "ecart": int(round(prix_max - p_c, -3)) if prix_max is not None else None,
        }
    alternatives = []
    if prix_max is not None:
        for j, v in enumerate(autres):
            s_max, _ = surface_max(len(villes) + j)
            if prix_cible[v] <= prix_max:
                alternatives.append({"ville": v, "prix_bien_cible": int(round(prix_cible[v], -3)),
                                     "surface_accessible": s_max})
        alternatives.sort(key=lambda a: a["prix_bien_cible"])

    # 3. alertes
    if resultat_ville and prix_max is not None:
        ec = resultat_ville["ecart"]
        if ec < 0:
            alertes.append({"niveau": "danger", "titre": "Budget insuffisant pour ce bien",
                            "message": f"Un {type_bien} de {surface_cible} m² ({chambres} ch.) à {ville} est estimé à "
                                       f"{_fmt(resultat_ville['prix_bien_cible'])} DH, soit {_fmt(-ec)} DH au-dessus de "
                                       f"votre prix maximal de {_fmt(prix_max)} DH."})
        elif ec < 0.05 * prix_max:
            alertes.append({"niveau": "attention", "titre": "Budget très juste",
                            "message": "Le bien visé tient dans le budget avec moins de 5 % de marge : "
                                       "la moindre négociation ou les travaux le feraient dépasser."})
        if resultat_ville["surface_accessible"] and resultat_ville["surface_accessible"] < surface_cible:
            alertes.append({"niveau": "attention", "titre": "Surface difficile à atteindre",
                            "message": f"Avec ce budget, la surface théorique accessible à {ville} est d'environ "
                                       f"{resultat_ville['surface_accessible']} m², en dessous des {surface_cible} m² "
                                       "souhaités pour votre foyer."})
        if not resultat_ville["surface_accessible"]:
            alertes.append({"niveau": "danger", "titre": "Aucune surface accessible",
                            "message": f"Même les plus petits {type_bien}s à {ville} dépassent ce budget dans le modèle."})
        if resultat_ville["exemples_comparables"] < 20:
            alertes.append({"niveau": "info", "titre": "Peu d'exemples comparables",
                            "message": f"Le jeu de données contient seulement {resultat_ville['exemples_comparables']} "
                                       f"{type_bien}(s) à {ville} : les repères sont moins fiables."})
    if standing >= 8:
        alertes.append({"niveau": "attention", "titre": "Critère exigeant",
                        "message": "Un quartier de haut standing augmente nettement le prix au m² : "
                                   "c'est le critère le plus coûteux à respecter."})
    if mode == "comptant" and budget and budget < 300_000:
        alertes.append({"niveau": "attention", "titre": "Budget limité",
                        "message": "Avec moins de 300 000 DH, le financement par crédit est presque toujours nécessaire."})
    if capacite:
        alertes += [a for a in capacite["alertes"] if a["niveau"] != "ok"]
    if mode == "comptant" and not revenu:
        alertes.append({"niveau": "info", "titre": "Et avec un crédit ?",
                        "message": "Indiquez votre revenu mensuel (ex. « je gagne 15 000 DH par mois ») "
                                   "pour calculer ce que vous pourriez acheter en ajoutant un crédit."})

    # 4. plan d'achat personnalise
    prix_ref = min(prix_max, resultat_ville["prix_bien_cible"]) if (prix_max and resultat_ville) else prix_max
    plan = plan_achat(prix_ref, frais, mode)

    manquants = []
    if not ville:
        manquants.append("la ville")
    if not (budget or revenu):
        manquants.append("votre budget ou vos revenus")
    return {
        "projet": projet, "mode": mode, "hypotheses": hypotheses, "manquants": manquants,
        "budget": {"montant": budget, "prix_max": int(round(prix_max, -3)) if prix_max else None,
                   "frais": frais, "capacite": capacite and {k: capacite[k] for k in (
                       "mensualite_max", "capacite_emprunt", "budget_total", "prix_accessible",
                       "apport_conseille", "durees")}},
        "bien_vise": {"type_bien": type_bien, "surface": surface_cible, "chambres": chambres,
                      "standing": standing},
        "ville": resultat_ville, "alternatives": alternatives[:4], "alertes": alertes, "plan": plan,
    }


def plan_achat(prix, frais, mode):
    """Etapes d'achat avec montants calcules (avance au compromis, frais a l'acte)."""
    avance = int(round((prix or 0) * 0.10, -3))
    etapes = [
        {"titre": "Valider son budget", "duree": "Semaine 1",
         "detail": "Faire le diagnostic de capacité et rassembler 3 derniers bulletins de salaire, relevés bancaires et avis d'imposition."},
        {"titre": "Rencontrer 2 ou 3 banques" if mode == "credit" else "Préparer les fonds",
         "duree": "Semaines 1 à 3",
         "detail": "Obtenir un accord de principe écrit et comparer taux, assurance et frais de dossier."
                   if mode == "credit" else "Rendre les fonds disponibles et prévoir un compte dédié au projet."},
        {"titre": "Rechercher et visiter", "duree": "Semaines 2 à 8",
         "detail": "Comparer plusieurs biens avec l'estimateur ; vérifier luminosité, charges de copropriété, transports et écoles."},
        {"titre": "Vérifier le titre foncier", "duree": "Avant toute offre",
         "detail": "Demander le certificat de propriété récent à la Conservation foncière : propriétaire, hypothèques, saisies, servitudes."},
        {"titre": "Signer le compromis de vente", "duree": "Semaine 8 à 10",
         "detail": "Chez le notaire, avec une condition suspensive d'obtention du prêt."
                   + (f" Avance usuelle d'environ 10 % : {_fmt(avance)} DH." if prix else "")},
        {"titre": "Obtenir l'offre de prêt" if mode == "credit" else "Réunir le solde",
         "duree": "Semaines 10 à 14",
         "detail": "Déposer le dossier complet, souscrire l'assurance emprunteur et faire inscrire la garantie."
                   if mode == "credit" else "Virer le solde du prix sur le compte du notaire."},
        {"titre": "Signer l'acte définitif", "duree": "Semaine 14 à 16",
         "detail": "Payer le solde et les frais d'acquisition"
                   + (f" (environ {_fmt(frais['total'])} DH)" if frais else "") + ", puis récupérer les clés."},
        {"titre": "Inscription et emménagement", "duree": "Après l'acte",
         "detail": "Le notaire enregistre l'acte et l'inscrit à la Conservation foncière ; prévoir déménagement, assurance habitation et abonnements."},
    ]
    return etapes


def rediger(analyse):
    """Texte de reponse en francais, construit uniquement a partir de l'analyse."""
    p, b, v = analyse["projet"], analyse["budget"], analyse["ville"]
    lignes = []
    if analyse["manquants"] and not b["prix_max"]:
        return ("Pour analyser votre projet, il me manque " + " et ".join(analyse["manquants"])
                + ". Exemple : « Je dispose de 900 000 DH, je veux un appartement à Rabat pour ma famille. »")
    bien = analyse["bien_vise"]
    objectif = "y habiter" if p.get("usage") == "habiter" else ("investir" if p.get("usage") == "investir" else None)
    intro = f"Voici l'analyse de votre projet : {bien['type_bien']}" + (f" à {v['ville']}" if v else "")
    lignes.append(intro + (f" pour {objectif}." if objectif else "."))
    if b["prix_max"]:
        if analyse["mode"] == "comptant":
            lignes.append(f"Avec {_fmt(b['montant'])} DH au total, vous pouvez viser un prix d'environ "
                          f"{_fmt(b['prix_max'])} DH, car environ {_fmt(b['frais']['total'])} DH "
                          f"({str(b['frais']['pct_prix']).replace('.', ',')} % du prix) partent en frais d'acquisition.")
        else:
            c = b["capacite"]
            lignes.append(f"Avec vos revenus, votre mensualité maximale est d'environ {_fmt(c['mensualite_max'])} DH, "
                          f"soit une capacité d'emprunt de {_fmt(c['capacite_emprunt'])} DH et un prix accessible "
                          f"d'environ {_fmt(b['prix_max'])} DH, une fois les frais d'acquisition couverts.")
    if v:
        lignes.append(f"Pour votre foyer, le modèle estime un {bien['type_bien']} de {v['surface_cible']} m² "
                      f"({v['chambres_cible']} chambres) à {v['ville']} à environ {_fmt(v['prix_bien_cible'])} DH "
                      f"({_fmt(v['prix_m2'])} DH/m²).")
        if v["surface_accessible"]:
            lignes.append(f"La surface théoriquement accessible avec votre budget y est d'environ {v['surface_accessible']} m².")
    if analyse["alternatives"] and v and v["ecart"] is not None and v["ecart"] < 0:
        noms = ", ".join(f"{a['ville']} (≈ {_fmt(a['prix_bien_cible'])} DH)" for a in analyse["alternatives"][:3])
        lignes.append(f"Le même bien entre dans votre budget à : {noms}.")
    lignes.append("Les cartes ci-dessous détaillent les frais, les points d'attention et un plan d'achat étape par étape.")
    return "\n\n".join(lignes)
