"""Tests des fonctionnalites avancees : fiabilite, sensibilite, budget, suivi, derive."""
import os
import tempfile

os.environ.update(JWT_SECRET="x" * 40, ADMIN_EMAIL="admin@test.ma",
                  ADMIN_PASSWORD="motdepasse-admin",
                  DB_PATH=os.path.join(tempfile.mkdtemp(), "avance.db"),
                  LIMITE_LOGIN_PAR_MINUTE="1000", LIMITE_PAR_MINUTE="1000")

from fastapi.testclient import TestClient  # noqa: E402

from api.main import app  # noqa: E402

client = TestClient(app)
BIEN = {"ville": "Casablanca", "type_bien": "appartement", "surface": 95, "chambres": 3,
        "score_quartier": 7, "age": 10, "etage": 3, "jardin": 0, "parking": 1, "piscine": 0}


def entetes(email, mdp="motdepasse-1"):
    client.post("/auth/register", json={"email": email, "nom": "Test", "mot_de_passe": mdp})
    r = client.post("/auth/login", json={"email": email, "mot_de_passe": mdp})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_estimation_donne_prix_m2_et_fiabilite():
    h = entetes("f1@test.ma")
    e = client.post("/v1/estimate", json=BIEN, headers=h).json()
    assert e["prix_m2"] == round(e["prix"] / BIEN["surface"])
    assert e["fiabilite"]["niveau"] == "élevée" and e["fiabilite"]["exemples_comparables"] > 50


def test_fiabilite_faible_sans_exemple_comparable():
    h = entetes("f2@test.ma")
    riad = dict(BIEN, ville="El Jadida", type_bien="riad", surface=200, chambres=4)
    f = client.post("/v1/estimate", json=riad, headers=h).json()["fiabilite"]
    assert f["exemples_comparables"] == 0 and f["niveau"] in ("faible", "moyenne")


def test_sensibilite_surface_croissante_et_non_enregistree():
    h = entetes("s1@test.ma")
    r = client.post("/v1/estimate/sensibilite", json={"bien": BIEN, "variable": "surface"}, headers=h)
    assert r.status_code == 200
    prix = [p["prix"] for p in r.json()["points"]]
    # monotonie imposee sur 'surface' mais pas sur la variable derivee surface_par_chambre :
    # tendance croissante exigee, creux local tolere <= 3 % (limite documentee fiche modele)
    assert prix[-1] > prix[0]
    assert all(b >= a * 0.97 for a, b in zip(prix, prix[1:]))
    assert client.get("/v1/history", headers=h).json() == []


def test_sensibilite_variable_inconnue_refusee():
    h = entetes("s2@test.ma")
    r = client.post("/v1/estimate/sensibilite", json={"bien": BIEN, "variable": "prix"}, headers=h)
    assert r.status_code == 422


def test_budget_potentiel_coherent():
    h = entetes("b1@test.ma")
    r = client.get("/v1/budget/potentiel?budget=1500000&type_bien=appartement", headers=h)
    assert r.status_code == 200
    d = r.json()
    assert len(d["villes"]) == 10 and "annonces" in d["avertissement"]
    for v in d["villes"]:
        if v["accessible"]:
            assert v["prix_estime"] <= 1500000 + 1000
    petit = client.get("/v1/budget/potentiel?budget=2000000", headers=h).json()["villes"]
    grand = client.get("/v1/budget/potentiel?budget=4000000", headers=h).json()["villes"]
    s = {v["ville"]: v["surface_max"] or 0 for v in petit}
    assert all((v["surface_max"] or 0) >= s[v["ville"]] for v in grand)


def test_budget_exige_connexion():
    assert client.get("/v1/budget/potentiel?budget=1500000").status_code == 401


def test_suivi_regroupe_un_meme_bien_et_reste_prive():
    h, autre = entetes("t1@test.ma"), entetes("t2@test.ma")
    for _ in range(2):
        client.post("/v1/estimate", json=BIEN, headers=h)
    client.post("/v1/estimate", json=dict(BIEN, surface=120), headers=h)
    d = client.get("/v1/history/suivi", headers=h).json()
    assert len(d["biens"]) == 2 and sorted(b["nb_estimations"] for b in d["biens"]) == [1, 2]
    assert "marché" in d["note"]
    assert client.get("/v1/history/suivi", headers=autre).json()["biens"] == []


def test_explication_contient_diagnostic():
    h = entetes("x1@test.ma")
    r = client.post("/v1/estimate/explanation", json=BIEN, headers=h)
    assert r.status_code == 200
    d = r.json()
    assert "atouts" in d and "points_faibles" in d and d["fiabilite"]["niveau"]


def test_derive_reservee_admin_et_calculee():
    h = entetes("d1@test.ma")
    assert client.get("/admin/drift", headers=h).status_code == 403
    r = client.post("/auth/login", json={"email": "admin@test.ma", "mot_de_passe": "motdepasse-admin"})
    ha = {"Authorization": "Bearer " + r.json()["access_token"]}
    for i in range(30):                              # saisies decalees : surfaces tres grandes
        client.post("/v1/estimate", json=dict(BIEN, type_bien="villa", surface=900 + i, chambres=6), headers=h)
    d = client.get("/admin/drift", headers=ha).json()
    assert d["statut"] == "alerte" and "surface" in d["variables_en_alerte"]


def test_budget_signale_le_plafond_de_la_grille():
    h = entetes("b2@test.ma")
    villes = client.get("/v1/budget/potentiel?budget=50000000", headers=h).json()["villes"]
    assert all(v["au_plafond"] for v in villes if v["accessible"])


def test_sensibilite_contient_la_valeur_du_bien():
    h = entetes("s3@test.ma")
    for var in ["surface", "age", "etage"]:
        bien = dict(BIEN, surface=83, age=13, etage=7)
        r = client.post("/v1/estimate/sensibilite", json={"bien": bien, "variable": var}, headers=h).json()
        assert r["valeur_actuelle"] in [p["valeur"] for p in r["points"]]


def _chat(h, message):
    r = client.post("/v1/assistant/chat", headers=h, json={"message": message})
    assert r.status_code == 200
    return r.json()


def test_copilote_repond_aux_salutations_et_a_son_identite():
    client.post("/auth/register", json={"email": "aya@test.ma", "nom": "Aya", "mot_de_passe": "motdepasse-1"})
    tok = client.post("/auth/login", json={"email": "aya@test.ma", "mot_de_passe": "motdepasse-1"}).json()["access_token"]
    h = {"Authorization": "Bearer " + tok}
    r = _chat(h, "salut")
    assert r["mode"] == "conversation" and "Bonjour Aya" in r["reponse"] and r["sources"] == []
    r = _chat(h, "Bonjour, ça va ?")
    assert r["mode"] == "conversation" and "très bien" in r["reponse"]
    r = _chat(h, "tu es qui ?")
    assert r["mode"] == "conversation" and "Copilote ImmoAI" in r["reponse"]
    assert _chat(h, "merci beaucoup")["mode"] == "conversation"


def test_copilote_question_immobiliere_avec_salutation_va_aux_guides():
    h = entetes("aya2@test.ma")
    r = _chat(h, "Bonjour, quels documents vérifier avant un achat immobilier ?")
    assert r["mode"] != "conversation" and r["sources"]
