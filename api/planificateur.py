"""Planificateur d'achat : calendrier previsionnel des demarches, documents et depenses.

Les montants viennent de calculs.py (frais d'acquisition, emprunt) : le calendrier
ne fait que les placer dans le temps. Les durees sont des reperes usuels.
"""
from datetime import date, timedelta

from api import calculs

# (cle, titre, semaine_debut, semaine_fin, demarches, documents)
ETAPES = [
    ("budget", "Valider son budget", 0, 1,
     ["Faire le diagnostic de capacité d'achat", "Fixer le prix maximal et l'apport mobilisable"],
     ["Carte d'identité nationale (CIN)", "3 derniers bulletins de salaire", "Relevés bancaires des 6 derniers mois",
      "Attestation de travail", "Tableau d'amortissement des crédits en cours"]),
    ("banque", "Consulter les banques", 1, 3,
     ["Demander un accord de principe à 2 ou 3 banques", "Comparer taux, assurance emprunteur et frais de dossier"],
     ["Dossier de crédit complet", "Attestation de salaire ou bilans (indépendants)", "Avis d'imposition"]),
    ("recherche", "Rechercher et visiter", 2, 8,
     ["Visiter plusieurs biens et estimer chacun dans l'application", "Vérifier charges, transports, écoles et état du bien"],
     ["Liste de vos critères", "Fiches d'estimation et comparaisons"]),
    ("verifications", "Vérifications juridiques", 7, 8,
     ["Demander un certificat de propriété récent à la Conservation foncière",
      "Vérifier hypothèques, saisies, oppositions et servitudes", "Contrôler la conformité (permis, plan)"],
     ["Certificat de propriété du titre foncier", "Plan cadastral", "Règlement de copropriété",
      "Quitus du syndic", "Attestation de paiement de la taxe de services communaux"]),
    ("compromis", "Signer le compromis de vente", 9, 9,
     ["Signer chez le notaire avec condition suspensive d'obtention du prêt", "Verser l'avance prévue"],
     ["CIN des deux parties", "Certificat de propriété", "Accord de principe bancaire"]),
    ("pret", "Obtenir l'offre de prêt", 10, 13,
     ["Déposer le dossier définitif", "Souscrire l'assurance emprunteur", "Accepter l'offre de prêt"],
     ["Compromis de vente signé", "Offre de prêt", "Attestation d'assurance emprunteur"]),
    ("acte", "Signer l'acte définitif", 14, 14,
     ["Virer le solde et les frais sur le compte du notaire", "Signer l'acte et recevoir les clés"],
     ["CIN", "Offre de prêt acceptée", "Justificatif du virement de l'apport"]),
    ("apres", "Inscription et emménagement", 15, 20,
     ["Suivre l'inscription de l'acte à la Conservation foncière", "Assurance habitation, déménagement, abonnements"],
     ["Copie de l'acte définitif", "Nouveau certificat de propriété à votre nom"]),
]
DUREE_REFERENCE = 14            # semaines entre le debut et l'acte


def _f(n):
    return f"{int(round(n)):,}".replace(",", " ")


def planifier(prix, apport, avec_credit=True, debut=None, date_acte=None, faites=()):
    debut = debut or date.today()
    if date_acte and date_acte > debut + timedelta(weeks=4):
        echelle = max(4, (date_acte - debut).days / 7) / DUREE_REFERENCE
    else:
        echelle = 1.0
    emprunt = calculs.emprunt_necessaire(prix, apport) if avec_credit else 0.0
    frais = calculs.frais_achat(prix, emprunt)
    postes = {p["libelle"]: p["montant"] for p in frais["postes"]}
    avance = int(round(prix * 0.10, -3))
    solde = int(round(prix - avance))
    depenses = {
        "compromis": [{"libelle": "Avance sur le prix (≈ 10 %)", "montant": avance}],
        "pret": [{"libelle": k, "montant": postes[k]} for k in ("Frais de dossier bancaire", "Garantie hypothécaire") if k in postes],
        "acte": [{"libelle": "Solde du prix" + (f" (dont prêt {_f(round(emprunt, -3))} DH)" if emprunt else ""),
                  "montant": solde}]
                + [{"libelle": k, "montant": v} for k, v in postes.items()
                   if k not in ("Frais de dossier bancaire", "Garantie hypothécaire")],
    }
    etapes, cumul_apport = [], 0
    pret_restant = emprunt
    for cle, titre, s0, s1, demarches, documents in ETAPES:
        if cle in ("banque", "pret") and not avec_credit:
            continue
        d0 = debut + timedelta(weeks=round(s0 * echelle)) if cle != "apres" else None
        d1 = debut + timedelta(weeks=round(s1 * echelle)) if cle != "apres" else None
        if cle == "apres":
            acte = debut + timedelta(weeks=round(14 * echelle))
            d0, d1 = acte + timedelta(weeks=1), acte + timedelta(weeks=6)
        dep = depenses.get(cle, [])
        total = sum(x["montant"] for x in dep)
        # part payee par le pret : le solde du prix a l'acte
        finance = min(pret_restant, total) if cle == "acte" else 0
        pret_restant -= finance
        cumul_apport += total - finance
        etapes.append({"cle": cle, "titre": titre, "debut": d0.isoformat(), "fin": d1.isoformat(),
                       "demarches": demarches, "documents": documents, "depenses": dep,
                       "total": total, "finance_par_pret": int(round(finance)),
                       "apport_cumule": int(round(cumul_apport)), "fait": cle in faites})
    besoin_apport = etapes[-1]["apport_cumule"]
    alertes = []
    if besoin_apport > apport + 1000:                 # tolerance des arrondis au millier
        alertes.append({"niveau": "danger", "titre": "Apport insuffisant pour le calendrier",
                        "message": f"Les sommes à sortir de votre poche atteignent {_f(besoin_apport)} DH, "
                                   f"pour un apport de {_f(apport)} DH."})
    aujourd_hui = date.today()
    retard = [e for e in etapes if not e["fait"] and e["fin"] < aujourd_hui.isoformat()]
    if retard:
        alertes.append({"niveau": "attention", "titre": "Étapes en retard",
                        "message": "À rattraper : " + ", ".join(e["titre"] for e in retard) + "."})
    return {"debut": debut.isoformat(), "date_acte": next(e["debut"] for e in etapes if e["cle"] == "acte"),
            "prix": int(prix), "apport": int(apport), "emprunt": int(round(emprunt, -3)), "frais": frais,
            "etapes": etapes, "apport_necessaire": besoin_apport,
            "avancement": round(100 * sum(e["fait"] for e in etapes) / len(etapes)), "alertes": alertes}
