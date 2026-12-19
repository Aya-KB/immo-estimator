"""Analyse de documents immobiliers (PDF ou image) : OCR + extraction par regles.

L'analyse est faite localement sur le serveur : le document n'est envoye a aucun
service externe et seul le resultat de l'analyse est conserve, jamais le fichier.
Elle aide a preparer un rendez-vous ; elle ne remplace ni le notaire ni un juriste.
"""
import io
import re
import shutil
import unicodedata

TYPES_DOC = {
    "titre_foncier": ("Titre foncier / certificat de propriété",
                      ["titre foncier", "conservation fonciere", "certificat de propriete", "immatricul",
                       "reference fonciere", "conservateur", "t.f", "propriete dite"]),
    "compromis": ("Compromis de vente",
                  ["compromis", "promesse de vente", "promettant", "beneficiaire", "vendeur", "acquereur",
                   "acte definitif", "avance", "condition suspensive"]),
    "descriptif": ("Descriptif du logement",
                   ["descriptif", "superficie", "sejour", "cuisine", "salle de bain", "chambre", "etage",
                    "residence", "terrasse", "plan"]),
    "devis": ("Devis de travaux",
              ["devis", "prix unitaire", "quantite", "total ht", "total ttc", "tva", "validite", "main d'oeuvre",
               "fourniture"]),
    "financement": ("Document de financement",
                    ["offre de pret", "credit immobilier", "taux", "mensualite", "duree", "teg", "taeg",
                     "assurance", "emprunteur", "amortissement", "banque"]),
}

# informations attendues par type : (libelle, motifs qui prouvent sa presence)
ATTENDUS = {
    "titre_foncier": [("Numéro du titre foncier", [r"titre foncier n", r"t\.?f\.?\s*n", r"\b\d{2,7}/\d{1,3}\b"]),
                      ("Propriétaire(s) inscrit(s)", [r"proprietaire", r"au nom de"]),
                      ("Superficie", [r"\d+\s*(?:m2|m²|ca|ares|ha)\b", r"contenance", r"superficie"]),
                      ("Situation du bien", [r"situe", r"adresse", r"quartier", r"lotissement"]),
                      ("Charges et droits réels inscrits", [r"charges?", r"hypotheque", r"neant", r"droits? reels?"]),
                      ("Date de délivrance", ["_date"])],
    "compromis": [("Identité du vendeur et de l'acquéreur", [r"vendeur|promettant", r"acquereur|beneficiaire"]),
                  ("Prix de vente", ["_montant"]),
                  ("Montant de l'avance", [r"avance|acompte|arrhes"]),
                  ("Référence du titre foncier", [r"titre foncier", r"t\.?f\.?\s*n"]),
                  ("Désignation et superficie du bien", [r"\d+\s*(?:m2|m²)", r"superficie"]),
                  ("Date limite de signature de l'acte définitif", [r"acte definitif", r"au plus tard", r"delai"]),
                  ("Condition suspensive d'obtention du prêt", [r"condition suspensive", r"obtention (?:du|d'un) pret"]),
                  ("Répartition des frais", [r"frais .{0,40}charge"])],
    "descriptif": [("Superficie", [r"\d+\s*(?:m2|m²)"]), ("Nombre de pièces", [r"pieces?|chambres?"]),
                   ("Étage", [r"etage|rez"]), ("Annexes (parking, cave, terrasse)", [r"parking|garage|cave|terrasse|box"]),
                   ("Charges de copropriété", [r"charges|syndic|copropriete"]),
                   ("Année de construction ou état", [r"construi|annee|neuf|renove|etat"])],
    "devis": [("Entreprise et coordonnées", [r"ste|sarl|societe|entreprise|ice|rc\b|patente"]),
              ("Détail des postes", [r"quantite|prix unitaire|designation"]),
              ("Montant total", ["_montant"]), ("TVA", [r"tva"]), ("Délai d'exécution", [r"delai|duree des travaux"]),
              ("Durée de validité du devis", [r"validite|valable"]),
              ("Conditions de paiement", [r"paiement|acompte|reglement"]), ("Garantie", [r"garantie"])],
    "financement": [("Montant du prêt", ["_montant"]), ("Taux d'intérêt", [r"\d+[.,]?\d*\s*%"]),
                    ("Durée", [r"\d+\s*(?:ans|mois)"]), ("Mensualité", [r"mensualite|echeance"]),
                    ("Coût total ou TEG", [r"teg|taeg|cout total"]), ("Assurance emprunteur", [r"assurance"]),
                    ("Frais de dossier", [r"frais de dossier"]), ("Garanties exigées", [r"hypotheque|garantie|caution"]),
                    ("Remboursement anticipé", [r"remboursement anticipe"])],
}

VIGILANCE = [
    (r"hypothe", "Hypothèque mentionnée", "Vérifier si une hypothèque existante est levée avant la vente (mainlevée)."),
    (r"saisie|saisi conservatoire", "Saisie mentionnée", "Une saisie inscrite peut bloquer la vente : demander la situation exacte."),
    (r"opposition", "Opposition mentionnée", "Une opposition au titre foncier doit être levée avant l'acte."),
    (r"servitude", "Servitude", "Une servitude (passage, vue…) limite l'usage du bien : en comprendre l'étendue."),
    (r"indivision|indivis|heritiers|ayants droit", "Indivision / héritiers", "Tous les indivisaires ou héritiers doivent consentir à la vente."),
    (r"penalit|astreinte", "Pénalités", "Vérifier le montant et les cas de pénalité, et s'ils s'appliquent aux deux parties."),
    (r"dedit|arrhes", "Dédit ou arrhes", "Des arrhes peuvent être perdues en cas de renonciation : vérifier les conditions."),
    (r"clause resolutoire|resiliation de plein droit", "Clause résolutoire", "Le contrat peut être annulé automatiquement : en connaître les déclencheurs."),
    (r"sans condition suspensive|renonce .{0,30}condition", "Absence de condition suspensive",
     "Sans condition d'obtention du prêt, un refus de crédit peut faire perdre l'avance."),
    (r"taux variable|revisable", "Taux variable", "La mensualité peut augmenter : demander le plafond de variation."),
    (r"remboursement anticipe", "Remboursement anticipé", "Vérifier les indemnités en cas de remboursement anticipé."),
    (r"non titre|melkia|requisition", "Bien non titré ou en cours d'immatriculation",
     "Un bien non immatriculé présente plus de risques : demander l'avis du notaire avant tout versement."),
    (r"en l'etat|sans garantie", "Vente en l'état", "Aucun recours sur les défauts : faire inspecter le bien."),
    (r"litige|contentieux|proces", "Litige mentionné", "Demander la nature et l'état du litige."),
    (r"revision du prix|indexation", "Révision du prix", "Le prix peut évoluer : en connaître la formule et le plafond."),
]

QUESTIONS_TYPE = {
    "titre_foncier": ["Le certificat de propriété date-t-il de moins d'un mois ?",
                      "Des charges, hypothèques ou saisies sont-elles inscrites, et seront-elles levées avant l'acte ?",
                      "La superficie inscrite correspond-elle à la surface réelle du bien ?"],
    "compromis": ["L'avance est-elle versée sur le compte du notaire (et non au vendeur) ?",
                  "Que se passe-t-il si mon prêt est refusé ?",
                  "Quelle est la date limite de l'acte définitif et que se passe-t-il en cas de retard ?",
                  "Qui paie quels frais ?"],
    "descriptif": ["La surface indiquée est-elle la surface habitable ou la surface construite ?",
                   "Les annexes (parking, cave, terrasse) figurent-elles au titre foncier ?"],
    "devis": ["Le devis est-il ferme ou révisable ?", "Quelles garanties couvrent les travaux ?",
              "L'acompte demandé est-il proportionné à l'avancement ?"],
    "financement": ["Quel est le coût total du crédit, assurance comprise ?",
                    "Le taux est-il fixe pour toute la durée ?",
                    "Quelles sont les indemnités en cas de remboursement anticipé ?"],
    "autre": ["Quel est le rôle exact de ce document dans la vente ?"],
}

MOIS = {"janvier": 1, "fevrier": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6, "juillet": 7, "aout": 8,
        "septembre": 9, "octobre": 10, "novembre": 11, "decembre": 12}
TAILLE_MAX = 10 * 1024 * 1024


def ocr_disponible():
    try:
        import pytesseract  # noqa: F401
        return shutil.which("tesseract") is not None
    except ImportError:
        return False


def _ocr_image(donnees):
    import pytesseract
    from PIL import Image, ImageOps
    img = ImageOps.exif_transpose(Image.open(io.BytesIO(donnees))).convert("L")
    if max(img.size) < 1500:                       # petites photos : agrandir aide l'OCR
        f = 1500 / max(img.size)
        img = img.resize((int(img.width * f), int(img.height * f)))
    langues = "fra+ara" if "ara" in pytesseract.get_languages(config="") else "fra"
    return pytesseract.image_to_string(img, lang=langues)


def extraire_texte(nom, donnees):
    """(texte, methode, pages). Leve ValueError avec un message clair si impossible."""
    if len(donnees) > TAILLE_MAX:
        raise ValueError("fichier trop volumineux (10 Mo au maximum)")
    nom = nom.lower()
    if donnees[:4] == b"%PDF" or nom.endswith(".pdf"):
        from pypdf import PdfReader
        try:
            lecteur = PdfReader(io.BytesIO(donnees))
        except Exception:
            raise ValueError("PDF illisible ou protégé")
        if lecteur.is_encrypted:
            raise ValueError("PDF protégé par mot de passe")
        pages = lecteur.pages[:30]
        texte = "\n".join((p.extract_text() or "") for p in pages)
        if len(texte.strip()) >= 80:
            return texte, "texte du PDF", len(lecteur.pages)
        if not ocr_disponible():
            raise ValueError("ce PDF est une image scannée et l'OCR n'est pas installé sur ce serveur")
        morceaux = [_ocr_image(img.data) for p in pages for img in p.images]
        return "\n".join(morceaux), "OCR des pages scannées", len(lecteur.pages)
    if nom.endswith((".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff", ".bmp")) or donnees[:3] == b"\xff\xd8\xff" \
            or donnees[:8] == b"\x89PNG\r\n\x1a\n":
        if not ocr_disponible():
            raise ValueError("l'OCR (Tesseract) n'est pas installé sur ce serveur : importez plutôt un PDF texte")
        return _ocr_image(donnees), "OCR de l'image", 1
    raise ValueError("format non pris en charge : PDF, JPG ou PNG")


def _norm(t):
    t = unicodedata.normalize("NFD", t.lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn").replace("’", "'")


def _montants(texte):
    vus, res = set(), []
    motif = re.compile(r"(\d{1,3}(?:[ .\u202f\u00a0]\d{3})+(?:,\d{1,2})?|\d{3,}(?:[.,]\d{1,2})?)\s*"
                       r"(dh|dhs|mad|dirhams?)\b", re.I)
    for m in motif.finditer(texte):
        brut = m.group(1)
        try:
            if re.fullmatch(r"\d{4,}[.,]\d{1,2}", brut):            # 12500.50
                v = int(float(brut.replace(",", ".")))
            else:                                                    # 1.250.000,00 / 850 000
                entier = brut.split(",")[0] if re.search(r",\d{1,2}$", brut) else brut
                v = int(re.sub(r"[ .\u202f\u00a0]", "", entier))
        except ValueError:
            continue
        if v < 100 or v in vus:
            continue
        vus.add(v)
        debut = max(0, m.start() - 60)
        contexte = re.sub(r"\s+", " ", texte[debut:m.start()]).strip().rstrip(" :")
        libelle = re.split(r"[.;:\n]", contexte)[-1].strip()[-50:] or "montant"
        res.append({"montant": v, "contexte": libelle})
    return res


def _dates(texte_norm):
    res = []
    for m in re.finditer(r"\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b", texte_norm):
        j, mo, a = int(m.group(1)), int(m.group(2)), int(m.group(3))
        a += 2000 if a < 100 else 0
        if 1 <= j <= 31 and 1 <= mo <= 12 and 1950 <= a <= 2100:
            res.append(f"{j:02d}/{mo:02d}/{a}")
    for m in re.finditer(r"\b(\d{1,2})(?:er)?\s+(" + "|".join(MOIS) + r")\s+(\d{4})\b", texte_norm):
        res.append(f"{int(m.group(1)):02d}/{MOIS[m.group(2)]:02d}/{m.group(3)}")
    return list(dict.fromkeys(res))[:15]


def analyser_texte(texte):
    n = _norm(texte)
    scores = {k: sum(n.count(mot) for mot in mots) for k, (_, mots) in TYPES_DOC.items()}
    type_doc = max(scores, key=scores.get) if max(scores.values()) >= 2 else "autre"
    montants = _montants(texte)
    dates = _dates(n)
    surfaces = list(dict.fromkeys(re.findall(r"(\d{2,5}(?:[.,]\d{1,2})?)\s*(?:m2|m²)", n)))[:6]
    taux = list(dict.fromkeys(re.findall(r"(\d{1,2}[.,]\d{1,3})\s*%", n)))[:6]
    references = list(dict.fromkeys(re.findall(r"(?:titre foncier|t\.f\.?)\s*(?:n[°o.]*\s*)?([\d/ -]{3,20}\d)", n)))[:4]

    presents, manquants = [], []
    for libelle, motifs in ATTENDUS.get(type_doc, []):
        ok = any((m == "_montant" and montants) or (m == "_date" and dates)
                 or (not m.startswith("_") and re.search(m, n)) for m in motifs)
        (presents if ok else manquants).append(libelle)

    vigilance = [{"titre": t, "conseil": c} for motif, t, c in VIGILANCE if re.search(motif, n)]
    if type_doc == "compromis" and not re.search(r"condition suspensive", n):
        vigilance.append({"titre": "Pas de condition suspensive repérée",
                          "conseil": "Demander l'ajout d'une condition d'obtention du prêt pour protéger l'avance."})

    questions = list(QUESTIONS_TYPE.get(type_doc, QUESTIONS_TYPE["autre"]))
    questions += [f"Le document ne mentionne pas clairement : {m.lower()}. Pouvez-vous le préciser ?" for m in manquants[:4]]
    questions += [f"{v['titre']} : {v['conseil'][0].lower() + v['conseil'][1:]}" for v in vigilance[:3]]

    libelle_type = TYPES_DOC[type_doc][0] if type_doc in TYPES_DOC else "Document non identifié"
    principal = max(montants, key=lambda m: m["montant"]) if montants else None
    phrases = [f"Document identifié comme : {libelle_type.lower()}."]
    if principal:
        phrases.append(f"Montant le plus élevé : {principal['montant']:,} DH ({principal['contexte'] or 'sans libellé'}).".replace(",", " "))
    if dates:
        phrases.append(f"{len(dates)} date(s) repérée(s), la première étant le {dates[0]}.")
    if surfaces:
        phrases.append(f"Surface(s) mentionnée(s) : {', '.join(s + ' m²' for s in surfaces[:3])}.")
    phrases.append(f"{len(presents)} information(s) attendue(s) trouvée(s), {len(manquants)} manquante(s), "
                   f"{len(vigilance)} point(s) de vigilance.")
    return {"type": type_doc, "type_libelle": libelle_type, "resume": " ".join(phrases),
            "montants": sorted(montants, key=lambda m: -m["montant"])[:12], "dates": dates,
            "surfaces": surfaces, "taux": taux, "references_foncieres": references,
            "informations_presentes": presents, "informations_manquantes": manquants,
            "vigilance": vigilance, "questions_notaire": questions[:10],
            "nb_caracteres": len(texte.strip()),
            "avertissement": "Analyse automatique indicative : elle aide à préparer le rendez-vous et ne remplace pas l'avis d'un notaire."}
