import os
import tempfile

os.environ.update(JWT_SECRET="x" * 40, ADMIN_EMAIL="admin@test.ma",
                  ADMIN_PASSWORD="motdepasse-admin",
                  DB_PATH=os.path.join(tempfile.mkdtemp(), "test.db"),
                  LIMITE_LOGIN_PAR_MINUTE="1000", LIMITE_PAR_MINUTE="1000")

from fastapi.testclient import TestClient

from api.main import app

client = TestClient(app)
BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 100, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


def entetes(email, mdp="motdepasse-1"):
    client.post("/auth/register", json={"email": email, "nom": "Test", "mot_de_passe": mdp})
    r = client.post("/auth/login", json={"email": email, "mot_de_passe": mdp})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_health():
    r = client.get("/health")
    assert r.status_code == 200 and r.json()["modele_charge"]


def test_estimation_exige_connexion():
    assert client.post("/v1/estimate", json=BIEN).status_code == 401


def test_flux_complet():
    h = entetes("a@test.ma")
    r = client.post("/v1/estimate", json=BIEN, headers=h)
    assert r.status_code == 200
    e = r.json()
    assert e["bas"] < e["prix"] < e["haut"]
    assert len(client.get("/v1/history", headers=h).json()) == 1


def test_surface_plus_grande_prix_plus_eleve():
    h = entetes("b@test.ma")
    p1 = client.post("/v1/estimate", json=BIEN, headers=h).json()["prix"]
    p2 = client.post("/v1/estimate", json=dict(BIEN, surface=160), headers=h).json()["prix"]
    assert p2 > p1


def test_ville_inconnue_refusee():
    h = entetes("c@test.ma")
    assert client.post("/v1/estimate", json=dict(BIEN, ville="Paris"), headers=h).status_code == 422


def test_droits_admin():
    h = entetes("d@test.ma")
    assert client.get("/admin/stats", headers=h).status_code == 403
    r = client.post("/auth/login", json={"email": "admin@test.ma",
                                         "mot_de_passe": "motdepasse-admin"})
    ha = {"Authorization": "Bearer " + r.json()["access_token"]}
    assert client.get("/admin/stats", headers=ha).status_code == 200
