from django import forms

from .models import TYPES, VILLES


class BienForm(forms.Form):
    """Memes bornes que le schema pydantic Bien de l'API : on refuse AVANT d'appeler l'API."""
    ville = forms.ChoiceField(choices=[(v, v) for v in VILLES])
    type_bien = forms.ChoiceField(choices=[(t, t) for t in TYPES], label="Type de bien")
    surface = forms.FloatField(min_value=10, max_value=2000, label="Surface (m2)")
    chambres = forms.IntegerField(min_value=1, max_value=15)
    score_quartier = forms.IntegerField(min_value=1, max_value=10, label="Score quartier (1-10)")
    age = forms.IntegerField(min_value=0, max_value=150, label="Age (annees)")
    etage = forms.IntegerField(min_value=0, max_value=60)
    jardin = forms.BooleanField(required=False)
    parking = forms.BooleanField(required=False)
    piscine = forms.BooleanField(required=False)

    def corps_api(self):
        d = dict(self.cleaned_data)
        for c in ("jardin", "parking", "piscine"):
            d[c] = int(bool(d[c]))
        return d
