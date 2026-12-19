"""Assistant personnel d'achat : projet, capacite, planificateur, alertes, espace, documents."""
import os
import tempfile
from pathlib import Path

os.environ.update(JWT_SECRET="x" * 40, ADMIN_EMAIL="admin@test.ma", ADMIN_PASSWORD="motdepasse-admin",
                  DB_PATH=os.path.join(tempfile.mkdtemp(), "achat.db"),
                  LIMITE_LOGIN_PAR_MINUTE="1000", LIMITE_PAR_MINUTE="1000")

from fastapi.testclient import TestClient  # noqa: E402

from api import calculs  # noqa: E402
from api.assistant_achat import extraire_projet  # noqa: E402
from api.main import app  # noqa: E402

client = TestClient(app)
EXEMPLE = "Je dispose de 900 000 DH, je souhaite acheter un appartement à Rabat pour y habiter avec ma famille."
PDF = Path(__file__).parent / "fixtures" / "compromis_exemple.pdf"


def entetes(email):
    client.post("/auth/register", json={"email": email, "nom": "Test Achat", "mot_de_passe": "motdepasse-1"})
    r = client.post("/auth/login", json={"email": email, "mot_de_passe": "motdepasse-1"})
    return {"Authorization": "Bearer " + r.json()["access_token"]}


def test_extraction_du_projet():
    p = extraire_projet(EXEMPLE)
    assert p == {"ville": "Rabat", "type_bien": "appartement", "budget": 900000.0, "famille": True, "usage": "habiter"}
    p = extraire_projet("J'ai un apport de 200k, je gagne 18 000 DH par mois et un crédit en cours de 2 500 DH par mois, "
                        "villa à Marrakech sur 25 ans à 4,2 %")
    assert (p["apport"], p["revenu"], p["charges"], p["annees"], p["taux"]) == (200000, 18000, 2500, 25, 4.2)


def test_calculs_coherents():
    f = calculs.frais_achat(1_000_000)
    assert f["total"] == 40000 + 15200 + 11000 + 2500
    pm = calculs.prix_max_comptant(900_000)
    assert abs(pm + calculs.frais_achat(pm)["total"] - 900_000) < 2
    cap = calculs.capital_empruntable(5000, 4.5, 20)
    assert abs(calculs.mensualite(cap, 4.5, 20) - 5000) < 0.01


def test_assistant_analyse_le_projet_avec_les_calculateurs():
    h = entetes("achat1@test.ma")
    r = client.post("/v1/assistant/chat", json={"message": EXEMPLE}, headers=h).json()
    assert r["mode"] == "assistant_achat" and r["sources"] == []
    a = r["analyse"]
    assert a["budget"]["prix_max"] == round(calculs.prix_max_comptant(900_000), -3)
    assert a["ville"]["ville"] == "Rabat" and a["bien_vise"]["chambres"] == 3
    assert a["ville"]["ecart"] < 0 and any(x["titre"] == "Budget insuffisant pour ce bien" for x in a["alertes"])
    assert len(a["plan"]) >= 6 and "frais" in r["reponse"]
    # suite de la conversation : seul le revenu change, le reste est conserve
    r2 = client.post("/v1/assistant/chat", json={"message": "Je gagne 20 000 DH par mois",
                                                 "conversation_id": r["conversation_id"]}, headers=h).json()
    assert r2["mode"] == "assistant_achat" and r2["analyse"]["mode"] == "credit"
    assert r2["analyse"]["projet"]["ville"] == "Rabat"
    msgs = client.get(f"/v1/assistant/conversations/{r['conversation_id']}", headers=h).json()
    assert msgs[1]["analyse"]["ville"]["ville"] == "Rabat"
    # une question documentaire reste traitee par les guides
    r3 = client.post("/v1/assistant/chat", json={"message": "Quels documents faut-il pour un crédit immobilier ?"},
                     headers=h).json()
    assert r3["mode"] != "assistant_achat"


def test_diagnostic_de_capacite_et_alertes():
    h = entetes("achat2@test.ma")
    d = client.post("/v1/capacite", json={"revenu": 15000, "charges": 1000, "apport": 50000, "annees": 20,
                                          "taux": 4.5, "prix_vise": 1_500_000}, headers=h).json()
    assert d["mensualite_max"] == 5000
    titres = {a["titre"] for a in d["alertes"]}
    assert {"Mensualité trop lourde", "Apport insuffisant", "Budget dépassé"} <= titres
    assert any("durée" in a["message"] for a in d["alertes"] if a["titre"] == "Budget dépassé")
    sims = client.get("/v1/simulations", headers=h).json()
    assert sims[0]["type"] == "capacite"
    al = client.get("/v1/alertes", headers=h).json()["alertes"]
    assert any(a["titre"] == "Taux d'endettement élevé" for a in al)
    assert client.post("/v1/capacite", json={"revenu": -1}, headers=h).status_code == 422


def test_projet_planificateur_et_isolation():
    h, autre = entetes("achat3@test.ma"), entetes("achat4@test.ma")
    p = client.post("/v1/projets", json={"nom": "Appartement famille", "criteres": extraire_projet(EXEMPLE),
                                         "date_cible": "2027-09-30"}, headers=h)
    assert p.status_code == 201
    p = p.json()
    pl = p["planning"]
    assert pl["date_acte"][:7] in ("2027-09", "2027-10") and pl["etapes"][0]["cle"] == "budget"
    assert pl["apport_necessaire"] <= 901_000
    assert client.get(f"/v1/projets/{p['id']}", headers=autre).status_code == 404
    m = client.patch(f"/v1/projets/{p['id']}", json={"etapes_faites": ["budget", "inconnue"]}, headers=h).json()
    assert m["etapes_faites"] == ["budget"] and m["planning"]["etapes"][0]["fait"] is True
    al = client.get("/v1/alertes", headers=h).json()["alertes"]
    assert any(a["titre"] == "Budget dépassé" for a in al)
    assert client.post("/v1/projets", json={"nom": "X", "criteres": {"ville": "Paris", "budget": 1}}, headers=h).status_code == 422
    assert client.delete(f"/v1/projets/{p['id']}", headers=h).status_code == 204


def test_estimation_signale_les_incoherences_et_mon_espace():
    h = entetes("achat5@test.ma")
    e = client.post("/v1/estimate", json={"ville": "Rabat", "type_bien": "studio", "surface": 30, "chambres": 4,
                                          "score_quartier": 5, "age": 5, "etage": 1, "jardin": 0, "parking": 0,
                                          "piscine": 0}, headers=h).json()
    titres = {c["titre"] for c in e["coherence"]}
    assert "Surface par chambre trop faible" in titres and "Studio avec plusieurs chambres" in titres
    client.get(f"/v1/reports/estimations/{e['id']}.pdf", headers=h)
    client.post("/v1/calculs/credit", json={"prix": 900000, "apport": 100000, "taux": 4.5, "annees": 20}, headers=h)
    esp = client.get("/v1/espace", headers=h).json()
    assert esp["compteurs"]["estimations"] == 1 and esp["compteurs"]["rapports"] == 1
    assert esp["simulations"][0]["type"] == "credit"
    assert any(a["titre"] == "Caractéristiques incohérentes" for a in client.get("/v1/alertes", headers=h).json()["alertes"])


def test_analyse_de_document_pdf():
    h, autre = entetes("achat6@test.ma"), entetes("achat7@test.ma")
    r = client.post("/v1/documents", files={"fichier": ("compromis.pdf", PDF.read_bytes(), "application/pdf")}, headers=h)
    assert r.status_code == 201
    a = r.json()
    assert a["type"] == "compromis" and a["montants"][0]["montant"] == 1150000
    assert "15/01/2027" in a["dates"] and "Condition suspensive d'obtention du prêt" in a["informations_manquantes"]
    assert any(v["titre"] == "Hypothèque mentionnée" for v in a["vigilance"]) and a["questions_notaire"]
    assert client.get("/v1/documents", headers=autre).json() == []
    assert client.delete(f"/v1/documents/{a['id']}", headers=autre).status_code == 404
    mauvais = client.post("/v1/documents", files={"fichier": ("x.txt", b"bonjour", "text/plain")}, headers=h)
    assert mauvais.status_code == 422


def test_suggestions_de_suivi_et_avis():
    h, autre = entetes("sugg1@test.ma"), entetes("sugg2@test.ma")
    r = client.post("/v1/assistant/chat", json={"message": EXEMPLE}, headers=h).json()
    s = r["suggestions"]
    assert 1 <= len(s) <= 3 and any("gagne" in x for x in s)      # le revenu manque : le copilote le propose
    assert any(x.startswith("Et à ") for x in s)                    # budget insuffisant : ville alternative
    r2 = client.post("/v1/assistant/chat", json={"message": "Quels documents faut-il pour un crédit immobilier ?"},
                     headers=h).json()
    assert r2["suggestions"] and all(x != "Quels documents faut-il pour un crédit immobilier ?" for x in r2["suggestions"])
    from api.main import rechercher_documents
    assert all(rechercher_documents(x, 1) for x in r2["suggestions"])   # chaque suggestion a une reponse
    salut = client.post("/v1/assistant/chat", json={"message": "Bonjour"}, headers=h).json()
    assert len(salut["suggestions"]) == 3
    mid = r["message_id"]
    assert client.post(f"/v1/assistant/messages/{mid}/avis", json={"note": 1}, headers=h).json()["avis"] == 1
    assert client.post(f"/v1/assistant/messages/{mid}/avis", json={"note": 1}, headers=autre).status_code == 404
    assert client.post(f"/v1/assistant/messages/{mid}/avis", json={"note": 5}, headers=h).status_code == 422
    msgs = client.get(f"/v1/assistant/conversations/{r['conversation_id']}", headers=h).json()
    assert msgs[1]["avis"] == 1 and msgs[1]["suggestions"] == s and msgs[1]["id"] == mid


def test_modifier_une_question_remplace_la_suite():
    h = entetes("edit1@test.ma")
    r1 = client.post("/v1/assistant/chat", json={"message": EXEMPLE}, headers=h).json()
    cid = r1["conversation_id"]
    r2 = client.post("/v1/assistant/chat", json={"message": "Et à Kenitra ?", "conversation_id": cid}, headers=h).json()
    assert r2["analyse"]["projet"]["ville"] == "Kenitra"
    # on modifie la 2e question : la reponse precedente disparait, le projet repart de la 1re question
    r3 = client.post("/v1/assistant/chat", json={"message": "Et à Tanger ?", "conversation_id": cid,
                                                 "remplacer_depuis": r2["question_id"]}, headers=h).json()
    assert r3["analyse"]["projet"]["ville"] == "Tanger" and r3["analyse"]["projet"]["budget"] == 900000
    msgs = client.get(f"/v1/assistant/conversations/{cid}", headers=h).json()
    assert [m["contenu"] for m in msgs if m["role"] == "user"] == [EXEMPLE, "Et à Tanger ?"]
    # regenerer la premiere reponse
    r4 = client.post("/v1/assistant/chat", json={"message": EXEMPLE, "conversation_id": cid,
                                                 "remplacer_depuis": r1["question_id"]}, headers=h).json()
    assert r4["analyse"]["projet"]["ville"] == "Rabat"
    assert len(client.get(f"/v1/assistant/conversations/{cid}", headers=h).json()) == 2
    autre = entetes("edit2@test.ma")
    assert client.post("/v1/assistant/chat", json={"message": "Et à Fes ?", "conversation_id": cid,
                                                   "remplacer_depuis": r4["question_id"]}, headers=autre).status_code == 404
