"""Tests REELS : le temoin appelle la vraie API FastAPI (port 8200) qui doit etre lancee.

python manage.py test estimations -v 2
"""
import re
from unittest import mock

from django.test import TestCase, override_settings

from .models import Verification

TEMOIN = {"ville": "Casablanca", "type_bien": "appartement", "surface": "95", "chambres": "3",
          "score_quartier": "7", "age": "10", "etage": "3", "parking": "on"}


class ParcoursEstimation(TestCase):
    def test_1_temoin_appel_api_et_historique(self):
        r = self.client.post("/", TEMOIN)
        self.assertEqual(r.status_code, 200)
        v = Verification.objects.get()
        print(f"\n[django] temoin -> prix={v.prix} bas={v.bas} haut={v.haut} "
              f"modele={v.version_modele!r} request_id={v.request_id}")
        self.assertRegex(v.request_id, r"^[0-9a-f-]{36}$")
        self.assertContains(r, v.request_id)

    def test_2_surface_negative_refusee_sans_appel_api(self):
        with mock.patch("estimations.service.requests.post") as post:
            r = self.client.post("/", {**TEMOIN, "surface": "-5"})
        erreurs = re.findall(r'<ul class="errorlist"[^>]*><li>(.*?)</li>', r.content.decode())
        print(f"\n[django] surface=-5 -> erreurs formulaire={erreurs} appels API={post.call_count}")
        self.assertEqual(post.call_count, 0)
        self.assertEqual(Verification.objects.count(), 0)

    @override_settings(IMMO_API_URL="http://localhost:8299")      # rien n'ecoute ici
    def test_3_api_arretee_message_clair(self):
        r = self.client.post("/", TEMOIN)
        texte = re.search(r'id="erreur">(.*?)<', r.content.decode()).group(1)
        print(f"\n[django] API arretee -> HTTP {r.status_code} message={texte!r}")
        self.assertIn("Service d&#x27;estimation indisponible", texte)
        self.assertEqual(Verification.objects.count(), 0)
