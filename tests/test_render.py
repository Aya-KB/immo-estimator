"""Point d'entree mono-service (Render) : site a la racine, API sous /api."""
import os
import tempfile
from pathlib import Path

SITE = Path(tempfile.mkdtemp())
(SITE / "assets").mkdir()
(SITE / "index.html").write_text('<div id="root"></div>', encoding="utf-8")
(SITE / "assets" / "app-123.js").write_text("console.log(1)", encoding="utf-8")
os.environ["STATIC_DIR"] = str(SITE)
os.environ.setdefault("JWT_SECRET", "x" * 40)
os.environ.setdefault("DB_PATH", os.path.join(tempfile.mkdtemp(), "render.db"))

from fastapi.testclient import TestClient  # noqa: E402

from api.render_app import app  # noqa: E402

client = TestClient(app)


def test_site_et_routes_du_front():
    for chemin in ("/", "/estimer", "/admin/journal"):
        r = client.get(chemin)
        assert r.status_code == 200 and 'id="root"' in r.text and r.headers["cache-control"] == "no-store"
    r = client.get("/assets/app-123.js")
    assert r.status_code == 200 and "immutable" in r.headers["cache-control"]


def test_api_sous_prefixe_et_sante():
    assert client.get("/health").json()["statut"] == "ok"
    assert client.get("/api/health").json()["modele_charge"] is True
    assert client.get("/api/route-inexistante").status_code == 404
    assert client.get("/api/v1/history").status_code in (401, 403)
