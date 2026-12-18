"""Couche service : seul endroit qui parle a l'API FastAPI ImmoAI."""
import logging

import requests
from django.conf import settings

journal = logging.getLogger("estimations")


class ServiceIndisponible(Exception):
    """API arretee, trop lente ou en erreur : message generique pour l'utilisateur."""


class DonneesRefusees(Exception):
    """L'API a repondu 422 (ne devrait pas arriver : le formulaire a les memes bornes)."""


def _jeton():
    r = requests.post(f"{settings.IMMO_API_URL}/auth/login", timeout=settings.IMMO_API_TIMEOUT,
                      json={"email": settings.IMMO_SERVICE_EMAIL,
                            "mot_de_passe": settings.IMMO_SERVICE_PASSWORD})
    r.raise_for_status()
    return r.json()["access_token"]


def estimer(bien: dict) -> dict:
    """Renvoie la reponse de /v1/estimate + request_id (en-tete X-Request-ID)."""
    try:
        jeton = _jeton()
        r = requests.post(f"{settings.IMMO_API_URL}/v1/estimate", json=bien,
                          headers={"Authorization": f"Bearer {jeton}"},
                          timeout=settings.IMMO_API_TIMEOUT)
        if r.status_code == 422:
            raise DonneesRefusees(r.json().get("detail"))
        r.raise_for_status()
    except DonneesRefusees:
        raise
    except (requests.RequestException, ValueError, KeyError) as e:
        journal.warning("API indisponible : %s", type(e).__name__)
        raise ServiceIndisponible() from e
    data = r.json()
    data["request_id"] = r.headers.get("X-Request-ID", "")
    journal.info("estimation request_id=%s prix=%s", data["request_id"], data["prix"])
    return data
