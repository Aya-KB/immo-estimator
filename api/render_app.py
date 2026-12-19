"""Point d'entree pour un hebergement en un seul service (Render).

L'interface React construite est servie a la racine et l'API sous /api, comme
le fait nginx dans le deploiement Kubernetes : le code du front ne change pas.
"""
import os
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.staticfiles import StaticFiles

from api.main import app as api, health

SITE = Path(os.getenv("STATIC_DIR", Path(__file__).resolve().parent.parent / "site"))


class SiteMonoPage(StaticFiles):
    """Fichiers statiques avec repli sur index.html pour les routes du routeur React."""

    async def get_response(self, path, scope):
        try:
            reponse = await super().get_response(path, scope)
        except StarletteHTTPException as e:
            if e.status_code != 404:
                raise
            reponse = FileResponse(SITE / "index.html")
        if path.replace("\\", "/").startswith("assets/"):
            reponse.headers["Cache-Control"] = "public, max-age=31536000, immutable"
        elif reponse.media_type == "text/html":
            reponse.headers["Cache-Control"] = "no-store"
        return reponse


app = FastAPI(title="ImmoAI Maroc", docs_url=None, redoc_url=None, openapi_url=None)
app.mount("/api", api)


@app.get("/health", include_in_schema=False)
def sante():
    return health()


if SITE.is_dir():
    app.mount("/", SiteMonoPage(directory=SITE, html=True), name="site")
