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


def test_assistant_exige_connexion():
    assert client.get("/v1/assistant/status").status_code == 401


def test_assistant_retrouve_guides_et_refuse_hors_corpus(monkeypatch):
    from api import main
    h = entetes("assistant@test.ma")
    status = client.get("/v1/assistant/status", headers=h)
    assert status.status_code == 200
    assert status.json()["documents"] >= 3
    trouvés = main.rechercher_documents("Quels documents vérifier avant un achat immobilier ?")
    assert trouvés and "achat" in trouvés[0]["document"]
    monkeypatch.setattr(main, "appeler_groq", lambda messages: "Réponse basée sur le guide.")
    answer = client.post("/v1/assistant/chat", headers=h,
                         json={"message": "Quels documents vérifier avant un achat immobilier ?"})
    assert answer.status_code == 200
    assert answer.json()["sources"]
    hors_sujet = client.post("/v1/assistant/chat", headers=h,
                             json={"message": "Raconte-moi une recette de gâteau."})
    assert hors_sujet.status_code == 200
    assert "ne pas l'inventer" in hors_sujet.json()["reponse"]
    assert hors_sujet.json()["mode"] == "aucun_document"
    assert hors_sujet.json()["sources"] == []


def test_assistant_fonctionne_sans_groq_et_conversations_supprimables(monkeypatch):
    monkeypatch.delenv("GROQ_API_KEY", raising=False)
    h = entetes("assistant-local@test.ma")
    reponse = client.post("/v1/assistant/chat", headers=h,
                          json={"message": "Quels documents vérifier avant un achat immobilier ?"})
    assert reponse.status_code == 200
    assert reponse.json()["mode"] == "guides_locaux"
    assert reponse.json()["sources"] and "guides" in reponse.json()["reponse"]
    assert len(reponse.json()["sources"]) == len(set(reponse.json()["sources"]))   # sans doublon
    cid = reponse.json()["conversation_id"]
    assert client.delete(f"/v1/assistant/conversations/{cid}", headers=h).status_code == 204
    assert client.get(f"/v1/assistant/conversations/{cid}", headers=h).status_code == 404


def test_marche_et_budget_exclusivement_simules():
    h=entetes("marche@test.ma")
    r=client.get("/v1/market/simulated",headers=h)
    assert r.status_code==200 and r.json()["nature"]=="simulee"
    assert r.json()["total_biens_simules"]==2000
    assert client.get("/v1/history/budget?max_dh=1000000",headers=h).json()==[]


def test_recherche_budget_reste_dans_l_historique_prive():
    proprietaire = entetes("budget-owner@test.ma")
    autre = entetes("budget-other@test.ma")
    estimation = client.post("/v1/estimate", json=BIEN, headers=proprietaire).json()
    trouvees = client.get("/v1/history/budget?max_dh=999999999", headers=proprietaire).json()
    assert [x["id"] for x in trouvees] == [estimation["id"]]
    assert client.get("/v1/history/budget?max_dh=999999999", headers=autre).json() == []


def test_bibliotheque_privee():
    h=entetes("bibliotheque@test.ma")
    e=client.post("/v1/estimate",json=BIEN,headers=h).json()
    assert client.post(f"/v1/favoris/{e['id']}",headers=h).status_code==201
    assert len(client.get("/v1/favoris",headers=h).json())==1
    d=client.post("/v1/dossiers",json={"nom":"Projet Rabat"},headers=h)
    assert d.status_code==201
    n=client.post("/v1/notes",json={"contenu":"Visiter samedi","estimation_id":e["id"],"dossier_id":d.json()["id"]},headers=h)
    assert n.status_code==201 and len(client.get("/v1/notes",headers=h).json())==1
    assert client.get("/v1/dossiers",headers=h).json()[0]["notes"]==1
    h2=entetes("autre@test.ma")
    assert client.get("/v1/favoris",headers=h2).json()==[]
    assert client.delete(f"/v1/dossiers/{d.json()['id']}",headers=h).status_code==204


def test_explication_estimation_authentifiee(monkeypatch):
    from api import main
    monkeypatch.setattr(main,"expliquer_bien",lambda b:{"facteurs":[{"facteur":"Surface"}]})
    assert client.post("/v1/estimate/explanation",json=BIEN).status_code==401
    h=entetes("shap@test.ma")
    r=client.post("/v1/estimate/explanation",json=BIEN,headers=h)
    assert r.status_code==200 and r.json()["facteurs"][0]["facteur"]=="Surface"


def test_previsualisation_what_if_ne_cree_pas_d_estimation(monkeypatch):
    from api import main
    h = entetes("whatif@test.ma")
    monkeypatch.setattr(main, "expliquer_bien", lambda b: {"prix_estime_dh": 1234567, "facteurs": []})
    avant = client.get("/v1/history", headers=h).json()
    resultat = client.post("/v1/estimate/explanation", json=BIEN, headers=h)
    apres = client.get("/v1/history", headers=h).json()
    assert resultat.status_code == 200 and resultat.json()["prix_estime_dh"] == 1234567
    assert apres == avant == []


def test_profil_modifiable_et_changement_email_confirme():
    h = entetes("profil@test.ma")
    nom = client.patch("/auth/me", headers=h, json={"nom": "Nouveau Nom"})
    assert nom.status_code == 200 and nom.json()["nom"] == "Nouveau Nom"
    refuse = client.patch("/auth/me", headers=h, json={"email": "nouveau@test.ma"})
    assert refuse.status_code == 401
    accepte = client.patch("/auth/me", headers=h,
                           json={"email": "nouveau@test.ma", "mot_de_passe_actuel": "motdepasse-1"})
    assert accepte.status_code == 200 and accepte.json()["email"] == "nouveau@test.ma"
    assert client.get("/auth/me", headers=h).json()["email"] == "nouveau@test.ma"
    changement = client.patch("/auth/me", headers=h, json={
        "mot_de_passe_actuel": "motdepasse-1", "mot_de_passe_nouveau": "motdepasse-2"})
    assert changement.status_code == 200
    assert client.post("/auth/login", json={"email": "nouveau@test.ma",
                                            "mot_de_passe": "motdepasse-1"}).status_code == 401
    assert client.post("/auth/login", json={"email": "nouveau@test.ma",
                                            "mot_de_passe": "motdepasse-2"}).status_code == 200


def test_rapport_pdf_prive_et_valide():
    h = entetes("rapport@test.ma")
    estimation = client.post("/v1/estimate", json=BIEN, headers=h).json()
    rapport = client.get(f"/v1/reports/estimations/{estimation['id']}.pdf", headers=h)
    assert rapport.status_code == 200
    assert rapport.headers["content-type"] == "application/pdf"
    assert rapport.content.startswith(b"%PDF-1.4") and b"%%EOF" in rapport.content
    autre = entetes("autre-rapport@test.ma")
    assert client.get(f"/v1/reports/estimations/{estimation['id']}.pdf", headers=autre).status_code == 404


def test_supervision_reservee_aux_administrateurs():
    utilisateur = entetes("monitor-user@test.ma")
    assert client.get("/admin/monitor", headers=utilisateur).status_code == 403
    admin = client.post("/auth/login", json={"email": "admin@test.ma", "mot_de_passe": "motdepasse-admin"})
    h_admin = {"Authorization": "Bearer " + admin.json()["access_token"]}
    resultat = client.get("/admin/monitor", headers=h_admin)
    assert resultat.status_code == 200
    assert resultat.json()["api"]["statut"] == "ok"
    assert resultat.json()["modele"]["charge"] is True
    assert resultat.json()["pipeline"]["drift"]["statut"] == "non_configure"
