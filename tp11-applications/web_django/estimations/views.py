from django.shortcuts import render

from . import service
from .forms import BienForm
from .models import Verification

TEMOIN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
          "score_quartier": 7, "age": 10, "etage": 3, "jardin": False, "parking": True,
          "piscine": False}


def estimer(request):
    resultat, erreur = None, None
    if request.method == "POST":
        form = BienForm(request.POST)
        if form.is_valid():                      # invalide -> aucun appel a l'API
            bien = form.corps_api()
            try:
                rep = service.estimer(bien)
                resultat = Verification.objects.create(
                    **bien, prix=rep["prix"], bas=rep["bas"], haut=rep["haut"],
                    version_modele=rep["version_modele"], request_id=rep["request_id"])
            except service.ServiceIndisponible:
                erreur = "Service d'estimation indisponible, reessayez plus tard."
            except service.DonneesRefusees:
                erreur = "Donnees refusees par le service d'estimation."
    else:
        form = BienForm(initial=TEMOIN)
    historique = Verification.objects.all()[:10]
    return render(request, "estimations/estimer.html",
                  {"form": form, "resultat": resultat, "erreur": erreur,
                   "historique": historique})
