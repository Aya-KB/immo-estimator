from django.db import models

VILLES = ["Casablanca", "Rabat", "Marrakech", "Tanger", "Agadir",
          "Fes", "Oujda", "Kenitra", "Meknes", "El Jadida"]
TYPES = ["appartement", "maison", "studio", "villa", "riad"]


class Verification(models.Model):
    """Historique : une ligne par estimation obtenue de l'API FastAPI."""
    ville = models.CharField(max_length=30, choices=[(v, v) for v in VILLES])
    type_bien = models.CharField(max_length=20, choices=[(t, t) for t in TYPES])
    surface = models.FloatField()
    chambres = models.PositiveSmallIntegerField()
    score_quartier = models.PositiveSmallIntegerField()
    age = models.PositiveSmallIntegerField()
    etage = models.PositiveSmallIntegerField()
    jardin = models.BooleanField(default=False)
    parking = models.BooleanField(default=False)
    piscine = models.BooleanField(default=False)
    prix = models.PositiveIntegerField()
    bas = models.PositiveIntegerField()
    haut = models.PositiveIntegerField()
    version_modele = models.CharField(max_length=80)
    request_id = models.CharField(max_length=36, db_index=True)
    date = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-date"]

    def __str__(self):
        return f"{self.type_bien} {self.surface:g} m2 a {self.ville} -> {self.prix} DH"
