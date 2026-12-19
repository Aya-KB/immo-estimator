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


def test_reponse_sans_nom_de_fichier_et_sources_titrees():
    h = entetes("src@test.ma")
    r = _chat(h, "Quels documents vérifier avant un achat immobilier ?")
    assert ".md" not in r["reponse"] and "guide-" not in r["reponse"]
    assert r["sources"] and all(not s.endswith(".md") for s in r["sources"])
    conv = client.get(f"/v1/assistant/conversations/{r['conversation_id']}", headers=h).json()
    assert all(not s.endswith(".md") for m in conv for s in m["sources"])


def test_nettoyage_des_citations():
    from api.main import nettoyer_reponse
    t = nettoyer_reponse("Vérifiez le titre [01-guide-achat-immobilier-maroc.md] (source : guide). Ensuite 02-guide-x.md.")
    assert ".md" not in t and "source" not in t.lower() and "titre." in t


def test_renommer_epingler_favori_et_isolement():
    h, autre = entetes("gest@test.ma"), entetes("gest2@test.ma")
    a = _chat(h, "salut")["conversation_id"]
    b = _chat(h, "merci")["conversation_id"]
    r = client.patch(f"/v1/assistant/conversations/{a}", headers=h, json={"titre": "Projet Rabat", "epinglee": True, "favori": True})
    assert r.status_code == 200 and r.json()["titre"] == "Projet Rabat" and r.json()["epinglee"] and r.json()["favori"]
    liste = client.get("/v1/assistant/conversations", headers=h).json()
    assert liste[0]["id"] == a                       # epinglee en tete meme si plus ancienne
    assert client.patch(f"/v1/assistant/conversations/{a}", headers=h, json={"titre": "  "}).status_code == 422
    assert client.patch(f"/v1/assistant/conversations/{a}", headers=autre, json={"favori": True}).status_code == 404
    assert client.patch(f"/v1/assistant/conversations/{a}", headers=h, json={"role": "x"}).status_code == 422
    assert client.delete(f"/v1/assistant/conversations/{b}", headers=h).status_code == 204


def test_a_propos_du_copilote():
    h = entetes("about@test.ma")
    d = client.get("/v1/assistant/about", headers=h).json()
    assert d["nom"] == "Copilote ImmoAI" and len(d["guides"]) == 3 and d["limites"] and d["confidentialite"]
    assert client.get("/v1/assistant/about").status_code == 401


def _admin():
    r = client.post("/auth/login", json={"email": "admin@test.ma", "mot_de_passe": "motdepasse-admin"})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_export_historique_csv_et_xlsx_limite_a_ses_biens():
    import io
    import zipfile
    h, autre = entetes("x1@test.ma"), entetes("x2@test.ma")
    client.post("/v1/estimate", json=BIEN, headers=h)
    client.post("/v1/estimate", json=dict(BIEN, ville="Rabat"), headers=autre)
    r = client.get("/v1/history/export?format=csv", headers=h)
    assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
    texte = r.content.decode("utf-8-sig").splitlines()
    assert texte[0].startswith("N°;Date;Ville") and len(texte) == 2 and "Casablanca" in texte[1]
    x = client.get("/v1/history/export?format=xlsx", headers=h)
    z = zipfile.ZipFile(io.BytesIO(x.content))
    feuille = z.read("xl/worksheets/sheet1.xml").decode()
    assert "Casablanca" in feuille and "Rabat" not in feuille and "autoFilter" in feuille
    assert client.get("/v1/history/export").status_code in (401, 403)


def test_export_neutralise_les_formules():
    from api.exports import vers_csv
    assert "'=SOMME(A1)" in vers_csv([("a", "A")], [{"a": "=SOMME(A1)"}]).decode("utf-8-sig")


def test_audit_trace_les_actions_sensibles_sans_secret():
    h = entetes("au1@test.ma")
    client.post("/auth/login", json={"email": "au1@test.ma", "mot_de_passe": "mauvais-mdp"})
    ha = _admin()
    uid = client.get("/auth/me", headers=h).json()["id"]
    client.patch(f"/admin/users/{uid}", json={"actif": False}, headers=ha)
    client.patch(f"/admin/users/{uid}", json={"actif": True}, headers=ha)
    assert client.get("/admin/audit", headers=h).status_code == 403
    j = client.get("/admin/audit?limite=200", headers=ha).json()
    codes = [e["code"] for e in j["evenements"]]
    for code in ("inscription", "connexion", "connexion_refusee", "compte_suspendu", "compte_reactive"):
        assert code in codes
    refus = next(e for e in j["evenements"] if e["code"] == "connexion_refusee")
    assert refus["succes"] is False and "au***@test.ma" in refus["details"]
    assert "mauvais-mdp" not in str(j) and "motdepasse" not in str(j)
    seuls_echecs = client.get("/admin/audit?echecs=true", headers=ha).json()["evenements"]
    assert seuls_echecs and all(not e["succes"] for e in seuls_echecs)
    assert client.get("/admin/audit?action=inconnue", headers=ha).status_code == 422


def test_export_admin_reserve_et_trace():
    h, ha = entetes("ad1@test.ma"), _admin()
    assert client.get("/admin/export/utilisateurs", headers=h).status_code == 403
    r = client.get("/admin/export/utilisateurs?format=csv", headers=ha)
    assert r.status_code == 200 and "ad1@test.ma" in r.content.decode("utf-8-sig")
    assert client.get("/admin/export/audit?format=xlsx", headers=ha).status_code == 200
    assert client.get("/admin/export/autre", headers=ha).status_code == 422
    assert any(e["code"] == "export_admin" for e in client.get("/admin/audit", headers=ha).json()["evenements"])


def test_espace_admin_activite_et_comptes_detailles():
    h, ha = entetes("act1@test.ma"), _admin()
    client.post("/v1/estimate", json=BIEN, headers=h)
    assert client.get("/admin/activite", headers=h).status_code == 403
    a = client.get("/admin/activite?jours=7", headers=ha).json()
    assert len(a["jours"]) == 7 and a["jours"][-1]["estimations"] >= 1 and a["jours"][-1]["inscriptions"] >= 1
    assert a["usage"]["estimations"] >= 1 and a["actifs_7j"] >= 1
    assert client.get("/admin/activite?jours=500", headers=ha).status_code == 422
    compte = next(c for c in client.get("/admin/users", headers=ha).json() if c["email"] == "act1@test.ma")
    assert compte["activite"]["estimations"] == 1 and compte["derniere_connexion"]
    assert "mdp_hash" not in compte
