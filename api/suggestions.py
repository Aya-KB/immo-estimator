"""Questions de suivi proposees apres chaque reponse du copilote.

Elles dependent du contexte (projet analyse, informations manquantes, theme de la
question) et, pour les questions documentaires, ne sont proposees que si les guides
peuvent vraiment y repondre : le copilote ne suggere pas une question sans reponse.
"""
import re
import unicodedata

THEMES = [
    (r"credit|pret|emprunt|banque|taux|mensualite|endettement",
     ["Quels documents préparer pour un dossier de crédit ?", "Comment comparer deux offres de crédit ?",
      "Qu'est-ce que l'assurance emprunteur ?", "Quel taux d'endettement les banques acceptent-elles ?"]),
    (r"titre foncier|conservation|notaire|compromis|acte|propriete",
     ["Comment vérifier un titre foncier ?", "Que contient un compromis de vente ?",
      "Quel est le rôle du notaire dans un achat ?", "Quels frais paie-t-on chez le notaire ?"]),
    (r"locat|loyer|rendement|louer|investi",
     ["Comment calculer un rendement locatif net ?", "Quelles charges déduire des loyers ?",
      "Quels risques pour un investissement locatif ?"]),
    (r"achat|acheter|acquerir|etape|document|visite",
     ["Quelles sont les étapes d'un achat immobilier au Maroc ?", "Quels documents vérifier avant d'acheter ?",
      "Qu'est-ce qu'un compromis de vente ?", "Quels frais prévoir en plus du prix ?"]),
]
DEPART = ["Je dispose de 900 000 DH, je veux un appartement à Rabat pour ma famille",
          "Quelles sont les étapes d'un achat immobilier au Maroc ?",
          "Comment comparer deux offres de crédit ?"]


def _norm(t):
    t = unicodedata.normalize("NFD", (t or "").lower())
    return "".join(c for c in t if unicodedata.category(c) != "Mn")


def pour_projet(analyse):
    p, v, b = analyse["projet"], analyse["ville"], analyse["budget"]
    s = []
    if analyse.get("manquants"):
        if "la ville" in analyse["manquants"]:
            s.append(f"Je cherche plutôt à Casablanca")
        if not (p.get("budget") or p.get("revenu")):
            s.append("Mon budget est de 1 000 000 DH")
    if not p.get("revenu"):
        s.append("Je gagne 15 000 DH par mois : que puis-je acheter avec un crédit ?")
    elif p.get("annees", 20) < 25:
        s.append("Et avec un crédit sur 25 ans ?")
    if v and v.get("ecart") is not None and v["ecart"] < 0 and analyse.get("alternatives"):
        s.append(f"Et à {analyse['alternatives'][0]['ville']} ?")
    elif v and v.get("ecart", 0) >= 0:
        s.append("Quels documents vérifier avant de signer le compromis ?")
    if analyse["bien_vise"]["chambres"] >= 3 and not p.get("chambres"):
        s.append(f"Et avec {analyse['bien_vise']['chambres'] - 1} chambres seulement ?")
    if b.get("frais"):
        s.append("Quels frais paie-t-on chez le notaire ?")
    s.append("Quelles sont les étapes d'un achat immobilier au Maroc ?")
    return list(dict.fromkeys(s))[:3]


def pour_question(message, reponse, rechercher, deja=()):
    """Questions du meme theme, que les guides savent traiter, hors questions deja posees."""
    t = _norm(message + " " + reponse)
    deja = {_norm(d) for d in deja}
    candidats = []
    for motif, questions in THEMES:
        if re.search(motif, t):
            candidats += questions
    candidats += [q for _, qs in THEMES for q in qs]          # repli : autres themes
    retenues = []
    for q in dict.fromkeys(candidats):
        if _norm(q) in deja or _norm(q) == _norm(message):
            continue
        if rechercher(q, 1):
            retenues.append(q)
        if len(retenues) == 3:
            break
    return retenues


def suggerer(message, reponse, mode, analyse, rechercher, deja=()):
    if mode == "assistant_achat" and analyse:
        return [q for q in pour_projet(analyse) if _norm(q) not in {_norm(d) for d in deja}][:3]
    if mode in ("conversation", "aucun_document"):
        return [q for q in DEPART if _norm(q) not in {_norm(d) for d in deja}][:3]
    return pour_question(message, reponse, rechercher, deja)
