"""API ImmoEstimator : authentification JWT, roles, estimation, historique."""
import hashlib
import json
import logging
import os
import secrets
import socket
import sqlite3
import time
import urllib.error
import urllib.request
import uuid
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional
from pathlib import Path

import joblib
import jwt
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, File, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field

from src.commun import TYPES, VILLES, construire
from api.exports import vers_csv, vers_xlsx
from api import assistant_achat, calculs, documents as docs_immo, planificateur, suggestions as suivi
from api.coherence import verifier_coherence


def charger_env_local():
    """Charge .env local sans écraser les variables injectées par Docker/Kubernetes."""
    chemin = Path(__file__).resolve().parent.parent / ".env"
    if not chemin.is_file():
        return
    for ligne in chemin.read_text(encoding="utf-8").splitlines():
        ligne = ligne.strip()
        if not ligne or ligne.startswith("#") or "=" not in ligne:
            continue
        nom, valeur = ligne.split("=", 1)
        nom, valeur = nom.strip(), valeur.strip().strip("\"'")
        if nom and nom.replace("_", "").isalnum():
            os.environ.setdefault(nom, valeur)


charger_env_local()

# ---------- configuration : tout vient de l'environnement (jamais en dur) ----------
JWT_SECRET = os.environ["JWT_SECRET"]
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET trop court (32 caracteres minimum)")
DB_PATH = os.getenv("DB_PATH", "data/app.db")
DUREE_JETON_MIN = int(os.getenv("DUREE_JETON_MIN", "60"))
LIMITE_ESTIMATIONS = int(os.getenv("LIMITE_PAR_MINUTE", "30"))
LIMITE_LOGIN = int(os.getenv("LIMITE_LOGIN_PAR_MINUTE", "10"))
ORIGINES = os.getenv("ORIGINES_AUTORISEES", "http://localhost:5173").split(",")
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = os.getenv("GROQ_MODEL", "openai/gpt-oss-120b")
BASE_DOCS = Path(__file__).resolve().parent.parent / "docs" / "assistant"

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
journal = logging.getLogger("immo-api")   # jamais d'e-mail, de mot de passe ni de jeton

VERSION_API = "2.10"
HOTE = socket.gethostname()
app = FastAPI(title="ImmoEstimator API", version=VERSION_API)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINES, allow_credentials=False,
                   allow_methods=["GET", "POST", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
                   expose_headers=["X-Request-ID"])


# ---------- base de donnees (sqlite3 de la bibliotheque standard) ----------
@contextmanager
def db():
    con = sqlite3.connect(DB_PATH, timeout=30)
    con.row_factory = sqlite3.Row
    try:
        yield con
        con.commit()
    finally:
        con.close()


def maintenant():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def hacher(mdp):
    sel = secrets.token_bytes(16)
    h = hashlib.pbkdf2_hmac("sha256", mdp.encode(), sel, 200_000)
    return "pbkdf2$200000$" + sel.hex() + "$" + h.hex()


def verifier(mdp, stocke):
    try:
        _, n, sel, h = stocke.split("$")
        calc = hashlib.pbkdf2_hmac("sha256", mdp.encode(), bytes.fromhex(sel), int(n))
        return secrets.compare_digest(calc.hex(), h)
    except Exception:
        return False


FAUX_HASH = hacher("mot-de-passe-factice")   # meme duree de calcul si l'e-mail est inconnu


def init_db():
    dossier = os.path.dirname(DB_PATH)
    if dossier:
        os.makedirs(dossier, exist_ok=True)
    with db() as con:
        con.executescript("""
            CREATE TABLE IF NOT EXISTS users(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                email TEXT UNIQUE NOT NULL, nom TEXT NOT NULL, mdp_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'user', actif INTEGER NOT NULL DEFAULT 1,
                cree_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS estimations(
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id),
                ville TEXT NOT NULL, type_bien TEXT NOT NULL, entrees TEXT NOT NULL,
                prix INTEGER NOT NULL, bas INTEGER NOT NULL, haut INTEGER NOT NULL,
                version_modele TEXT NOT NULL, cree_le TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS idx_est_user ON estimations(user_id);
            CREATE TABLE IF NOT EXISTS assistant_conversations(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
                titre TEXT NOT NULL, cree_le TEXT NOT NULL, modifie_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS assistant_messages(
                id INTEGER PRIMARY KEY AUTOINCREMENT, conversation_id INTEGER NOT NULL,
                user_id INTEGER NOT NULL, role TEXT NOT NULL, contenu TEXT NOT NULL,
                sources TEXT NOT NULL DEFAULT '[]', cree_le TEXT NOT NULL,
                FOREIGN KEY(conversation_id) REFERENCES assistant_conversations(id));
            CREATE INDEX IF NOT EXISTS idx_assistant_user ON assistant_conversations(user_id);
            CREATE TABLE IF NOT EXISTS dossiers(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
                nom TEXT NOT NULL, cree_le TEXT NOT NULL,
                UNIQUE(user_id,nom));
            CREATE TABLE IF NOT EXISTS favoris(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
                estimation_id INTEGER NOT NULL, cree_le TEXT NOT NULL,
                UNIQUE(user_id,estimation_id));
            CREATE TABLE IF NOT EXISTS notes(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL,
                estimation_id INTEGER, dossier_id INTEGER, contenu TEXT NOT NULL,
                cree_le TEXT NOT NULL, modifie_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS audit(
                id INTEGER PRIMARY KEY AUTOINCREMENT, cree_le TEXT NOT NULL,
                acteur_id INTEGER, action TEXT NOT NULL, cible_id INTEGER,
                details TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '',
                succes INTEGER NOT NULL DEFAULT 1);
            CREATE INDEX IF NOT EXISTS idx_audit_date ON audit(cree_le);
            CREATE TABLE IF NOT EXISTS projets(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, nom TEXT NOT NULL,
                criteres TEXT NOT NULL, etapes_faites TEXT NOT NULL DEFAULT '[]', date_cible TEXT,
                cree_le TEXT NOT NULL, modifie_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS simulations(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, type TEXT NOT NULL,
                titre TEXT NOT NULL, entrees TEXT NOT NULL, resultat TEXT NOT NULL, cree_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS comparaisons(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, ids TEXT NOT NULL,
                titre TEXT NOT NULL, cree_le TEXT NOT NULL, UNIQUE(user_id, ids));
            CREATE TABLE IF NOT EXISTS rapports(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, type TEXT NOT NULL,
                titre TEXT NOT NULL, lien TEXT NOT NULL DEFAULT '', cree_le TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS documents_analyses(
                id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, nom TEXT NOT NULL,
                type_doc TEXT NOT NULL, methode TEXT NOT NULL, analyse TEXT NOT NULL, cree_le TEXT NOT NULL);
            CREATE INDEX IF NOT EXISTS idx_projets_user ON projets(user_id);
            CREATE INDEX IF NOT EXISTS idx_simulations_user ON simulations(user_id);
        """)
        colonnes = {r["name"] for r in con.execute("PRAGMA table_info(assistant_conversations)")}
        for col in ("epinglee", "favori"):            # migration sans perte des conversations
            if col not in colonnes:
                con.execute(f"ALTER TABLE assistant_conversations ADD COLUMN {col} INTEGER NOT NULL DEFAULT 0")
        if "projet" not in colonnes:
            con.execute("ALTER TABLE assistant_conversations ADD COLUMN projet TEXT NOT NULL DEFAULT ''")
        cols_msg = {r["name"] for r in con.execute("PRAGMA table_info(assistant_messages)")}
        for col, defaut in (("donnees", "TEXT NOT NULL DEFAULT ''"), ("suggestions", "TEXT NOT NULL DEFAULT '[]'"),
                            ("avis", "INTEGER NOT NULL DEFAULT 0")):
            if col not in cols_msg:
                con.execute(f"ALTER TABLE assistant_messages ADD COLUMN {col} {defaut}")
        # le compte administrateur suit la configuration (ADMIN_EMAIL / ADMIN_PASSWORD) :
        # cree s'il manque, sinon remis admin, actif et avec le mot de passe configure
        email, mdp = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
        if email and mdp:
            email = email.strip().lower()
            ligne = con.execute("SELECT mdp_hash, role, actif FROM users WHERE email=?", (email,)).fetchone()
            if ligne is None:
                con.execute("INSERT OR IGNORE INTO users(email,nom,mdp_hash,role,actif,cree_le) "
                            "VALUES(?,?,?,?,1,?)",
                            (email, "Administrateur", hacher(mdp), "admin", maintenant()))
                journal.info("compte administrateur cree")
            elif ligne["role"] != "admin" or not ligne["actif"] or not verifier(mdp, ligne["mdp_hash"]):
                con.execute("UPDATE users SET role='admin', actif=1, mdp_hash=? WHERE email=?",
                            (ligne["mdp_hash"] if verifier(mdp, ligne["mdp_hash"]) else hacher(mdp), email))
                journal.info("compte administrateur synchronise avec la configuration")


# ---------- modele de production (exporte depuis le registre MLflow) ----------
MODELE = {}


def charger_modele():
    MODELE["m"] = joblib.load("models/prod/model.pkl")
    MODELE["meta"] = json.load(open("models/prod/meta.json"))
    MODELE["version"] = "immo-prix v%s (%s)" % (MODELE["meta"]["version_registre"],
                                                MODELE["meta"]["algorithme"])
    # echauffement : la premiere prediction a froid coutait plusieurs secondes
    X, _ = construire(pd.DataFrame([{"ville": VILLES[0], "type_bien": TYPES[0], "surface": 80,
                                     "chambres": 3, "score_quartier": 5, "age": 10, "etage": 1,
                                     "jardin": 0, "parking": 0, "piscine": 0}]))
    MODELE["m"].predict(X)


init_db()
charger_modele()
DEMARRAGE = time.time()


# ---------- limite de debit (en memoire, par processus) ----------
appels = defaultdict(deque)
ERREURS_API = deque(maxlen=50)


@app.middleware("http")
async def suivre_erreurs(request: Request, call_next):
    # N'accepte un identifiant fourni par le client que s'il a le format UUID;
    # cela empêche les valeurs arbitraires/injectables dans les journaux.
    try:
        request_id = str(uuid.UUID(request.headers.get("X-Request-ID", "")))
    except (ValueError, AttributeError):
        request_id = str(uuid.uuid4())
    request.state.request_id = request_id
    debut = time.perf_counter()
    try:
        response = await call_next(request)
    except Exception:
        ERREURS_API.append({"date": maintenant(), "methode": request.method,
                            "chemin": request.url.path, "statut": 500,
                            "request_id": request_id})
        journal.exception("erreur serveur request_id=%s %s %s", request_id,
                          request.method, request.url.path)
        raise
    response.headers["X-Request-ID"] = request_id
    if response.status_code >= 500:
        ERREURS_API.append({"date": maintenant(), "methode": request.method,
                            "chemin": request.url.path, "statut": response.status_code,
                            "request_id": request_id})
    journal.info("request_id=%s %s %s status=%s duration_ms=%.1f", request_id,
                 request.method, request.url.path, response.status_code,
                 (time.perf_counter() - debut) * 1000)
    return response


def limiter(cle, limite):
    t = time.time()
    f = appels[cle]
    while f and t - f[0] > 60:
        f.popleft()
    if len(f) >= limite:
        raise HTTPException(429, "trop de requetes, reessayez dans une minute")
    f.append(t)


def ip(req):
    return "ip:" + (req.client.host if req.client else "?")


# ---------- schemas ----------
ACTIONS_AUDIT = {
    "inscription": "Création de compte", "connexion": "Connexion",
    "connexion_refusee": "Connexion refusée", "profil_modifie": "Profil modifié",
    "mot_de_passe_modifie": "Mot de passe modifié", "role_modifie": "Rôle modifié",
    "compte_suspendu": "Compte suspendu", "compte_reactive": "Compte réactivé",
    "modele_recharge": "Modèle rechargé", "export_historique": "Export de l'historique",
    "export_admin": "Export administrateur",
}


def masquer_email(email):
    """Garde juste assez pour reconnaitre un compte : ya***@gmail.com."""
    nom, _, domaine_mail = (email or "").partition("@")
    return (nom[:2] + "***@" + domaine_mail) if domaine_mail else "***"


def auditer(action, acteur_id=None, cible_id=None, details="", req=None, succes=True):
    """Trace une action sensible. Jamais de mot de passe ni de jeton dans les details."""
    try:
        with db() as con:
            con.execute("INSERT INTO audit(cree_le,acteur_id,action,cible_id,details,ip,succes) "
                        "VALUES(?,?,?,?,?,?,?)",
                        (maintenant(), acteur_id, action, cible_id, details[:300],
                         ip(req)[3:] if req is not None else "", int(succes)))
    except sqlite3.Error:
        journal.warning("audit non enregistre : %s", action)


class Inscription(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=120, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    nom: str = Field(min_length=2, max_length=60)
    mot_de_passe: str = Field(min_length=8, max_length=128)


class Connexion(BaseModel):
    model_config = ConfigDict(extra="forbid")
    email: str = Field(max_length=120)
    mot_de_passe: str = Field(max_length=128)


class Bien(BaseModel):
    model_config = ConfigDict(extra="forbid")
    ville: Literal[tuple(VILLES)]
    type_bien: Literal[tuple(TYPES)]
    surface: float = Field(ge=10, le=2000, description="m2")
    chambres: int = Field(ge=1, le=15)
    score_quartier: int = Field(ge=1, le=10)
    age: int = Field(ge=0, le=150, description="annees")
    etage: int = Field(ge=0, le=60)
    jardin: int = Field(ge=0, le=1)
    parking: int = Field(ge=0, le=1)
    piscine: int = Field(ge=0, le=1)


class Estimation(BaseModel):
    id: int
    prix: int
    bas: int
    haut: int
    devise: str = "DH"
    marge: float
    version_modele: str
    prix_m2: Optional[int] = None
    fiabilite: Optional[dict] = None
    coherence: list = []


class Modif(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actif: Optional[bool] = None
    role: Optional[Literal["user", "admin"]] = None


class ProfilModif(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nom: Optional[str] = Field(default=None, min_length=2, max_length=60)
    email: Optional[str] = Field(default=None, max_length=120,
                                 pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    mot_de_passe_actuel: Optional[str] = Field(default=None, min_length=8, max_length=128)
    mot_de_passe_nouveau: Optional[str] = Field(default=None, min_length=8, max_length=128)


class QuestionAssistant(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=2, max_length=2000)
    conversation_id: Optional[int] = None
    remplacer_depuis: Optional[int] = None    # id d'un message utilisateur : modifier / regenerer a partir de lui


class NomDossier(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nom: str = Field(min_length=1, max_length=80)


class NotePerso(BaseModel):
    model_config = ConfigDict(extra="forbid")
    contenu: str = Field(min_length=1, max_length=2000)
    estimation_id: Optional[int] = None
    dossier_id: Optional[int] = None


def titre_guide(nom_fichier):
    """Titre lisible d'un guide (sa premiere ligne « # ... »), pour l'afficher en source."""
    try:
        for l in (BASE_DOCS / nom_fichier).read_text(encoding="utf-8").splitlines():
            if l.startswith("# "):
                return l[2:].strip()
    except OSError:
        pass
    return nom_fichier


def nettoyer_reponse(texte):
    """Retire du corps de la reponse toute citation de fichier : les sources sont affichees a part."""
    re = __import__("re")
    texte = re.sub(r"\[?\b\d{2}-[\w-]+\.(md|pdf)\b\]?", "", texte)
    texte = re.sub(r"\((selon|source|sources|d'apr[eè]s)[^)]*\)", "", texte, flags=re.I)
    texte = re.sub(r"\s+([.,;:!?])", r"\1", re.sub(r" {2,}", " ", texte))
    return re.sub(r"[ \t]+\n", "\n", texte).strip()


def rechercher_documents(question, limite=4):
    """Recherche lexicale locale : le contexte est borné aux guides versionnés."""
    re = __import__("re")
    mots = {w.lower() for w in re.findall(r"[\wÀ-ÿ]{3,}", question)}
    domaine = {"immobilier", "immobiliere", "immobilières", "immobiliers", "logement",
               "bien", "appartement", "maison", "achat", "acheter", "vente", "vendre",
               "location", "louer", "locatif", "loyer", "credit", "crédit", "emprunt",
               "pret", "prêt", "hypotheque", "hypothèque", "titre", "foncier", "terrain",
               "acquisition", "bail", "copropriete", "copropriété", "rendement", "agence",
               "estimation", "surface", "quartier", "proprietaire", "propriétaire"}
    if not mots.intersection(domaine):
        return []
    extraits = []
    for chemin in sorted(BASE_DOCS.glob("*.md")):
        texte = chemin.read_text(encoding="utf-8")
        paragraphes = [p.strip() for p in texte.split("\n\n") if len(p.strip()) > 40]
        for p in paragraphes:
            score = sum(1 for w in mots if w in p.lower())
            if score:
                extraits.append((score, chemin.name, p[:1800]))
    extraits.sort(key=lambda x: x[0], reverse=True)
    if not extraits or extraits[0][0] < 2:
        return []
    return [{"document": n, "titre": titre_guide(n), "extrait": p} for _, n, p in extraits[:limite]]


CAPACITES = ("• analyser votre projet d'achat : décrivez-le (« J'ai 900 000 DH, je veux un appartement à Rabat "
             "pour ma famille ») et je calcule budget, frais, surface accessible, alertes et plan d'achat,\n"
             "• estimer un bien et expliquer son prix,\n"
             "• vous guider pour un achat (documents, étapes, titre foncier),\n"
             "• vous aider sur le crédit immobilier et la capacité d'emprunt.")


def _sans_accents(t):
    import unicodedata
    return "".join(c for c in unicodedata.normalize("NFD", t.lower()) if unicodedata.category(c) != "Mn")


def reponse_conversation(message, nom):
    """Echanges courants (salutations, identite, remerciements) traites sans les guides.

    Renvoie None des que le message contient une vraie question immobiliere : elle part
    alors vers la recherche documentaire, meme si elle commence par « bonjour »."""
    re = __import__("re")
    t = " " + re.sub(r"[^a-z0-9 ]", " ", _sans_accents(message)) + " "
    if rechercher_documents(message) or len(t.split()) > 12:
        return None
    a = lambda *mots: any(f" {m} " in t for m in mots)
    prenom = (nom or "").split()[0] if nom else ""
    salut = a("salut", "bonjour", "bonsoir", "hello", "hi", "hey", "coucou", "salam", "slm", "assalam", "bjr", "cc")
    cava = a("ca va", "cv", "comment vas tu", "comment allez vous", "comment ca va", "labas", "la bas", "bien ou quoi")
    qui = a("qui es tu", "tu es qui", "t es qui", "vous etes qui", "qui etes vous", "ton nom", "tu t appelles",
            "presente toi", "c est quoi immoai", "tu es quoi", "es tu un robot", "es tu une ia")
    aide = a("aide", "aide moi", "help", "que peux tu", "que sais tu", "tu fais quoi", "tu sers a quoi", "quoi faire")
    merci = a("merci", "choukran", "shukran", "thanks", "top", "super", "parfait", "genial")
    bye = a("au revoir", "bye", "bslama", "a bientot", "a plus", "bonne journee", "bonne soiree")
    if not any([salut, cava, qui, aide, merci, bye]):
        return None
    morceaux = []
    if salut:
        morceaux.append(f"Bonjour {prenom} ! 👋" if prenom else "Bonjour ! 👋")
    if cava:
        morceaux.append("Je vais très bien, merci ! Et vous, comment avance votre projet immobilier ?")
    if qui:
        morceaux.append("Je suis le Copilote ImmoAI, l'assistant immobilier de la plateforme ImmoAI Maroc. "
                        "Je réponds à partir de guides immobiliers vérifiés et je cite mes sources ; "
                        "je ne remplace pas un notaire, une banque ou un agent immobilier.")
    if aide or (salut and not (cava or qui)):
        morceaux.append("Je peux vous aider à :\n" + CAPACITES + "\n\nPar exemple : « Quels documents vérifier avant un achat ? »")
    if merci:
        morceaux.append("Avec plaisir ! N'hésitez pas si vous avez une autre question sur votre projet.")
    if bye:
        morceaux.append("À bientôt, et bonne réussite pour votre projet immobilier !")
    return "\n\n".join(morceaux)


HORS_SUJET = ("Je suis spécialisé dans l'immobilier au Maroc, et je ne trouve pas cette information dans mes guides. "
              "Je préfère ne pas l'inventer.\n\nJe peux en revanche vous aider à :\n" + CAPACITES)


def appeler_groq(messages):
    cle = os.getenv("GROQ_API_KEY")
    if not cle:
        raise HTTPException(503, "Assistant non configuré sur le serveur.")
    payload = json.dumps({"model": GROQ_MODEL, "temperature": 0.2,
                          "max_completion_tokens": 700, "messages": messages}).encode()
    req = urllib.request.Request(GROQ_URL, payload,
        {"Authorization": "Bearer " + cle, "Content-Type": "application/json",
         "User-Agent": "ImmoAI-Maroc/1.0"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = json.loads(resp.read())
        return data["choices"][0]["message"]["content"]
    except (urllib.error.URLError, TimeoutError, KeyError, ValueError):
        journal.exception("appel assistant Groq echoue")
        raise HTTPException(502, "L’assistant est temporairement indisponible.")


# ---------- authentification ----------
schema = HTTPBearer(auto_error=False)


def creer_jeton(u):
    exp = datetime.now(timezone.utc) + timedelta(minutes=DUREE_JETON_MIN)
    return jwt.encode({"sub": str(u["id"]), "role": u["role"], "exp": exp},
                      JWT_SECRET, algorithm="HS256")


def utilisateur(cred: Optional[HTTPAuthorizationCredentials] = Depends(schema)):
    refus = HTTPException(401, "authentification requise ou jeton invalide",
                          headers={"WWW-Authenticate": "Bearer"})
    if cred is None:
        raise refus
    try:
        uid = int(jwt.decode(cred.credentials, JWT_SECRET, algorithms=["HS256"])["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise refus
    with db() as con:
        u = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    if u is None or not u["actif"]:
        raise refus
    return dict(u)            # le role vient de la base : une revocation est immediate


def admin(u=Depends(utilisateur)):
    if u["role"] != "admin":
        raise HTTPException(403, "reserve aux administrateurs")
    return u


def public(u):
    return {"id": u["id"], "email": u["email"], "nom": u["nom"], "role": u["role"],
            "actif": bool(u["actif"]), "cree_le": u["cree_le"]}


def ligne(r):
    return {"id": r["id"], "date": r["cree_le"], "ville": r["ville"],
            "type_bien": r["type_bien"], "entrees": json.loads(r["entrees"]),
            "prix": r["prix"], "bas": r["bas"], "haut": r["haut"],
            "version_modele": r["version_modele"]}


# ---------- routes publiques ----------
@app.get("/health")
def health():
    return {"statut": "ok", "modele_charge": "m" in MODELE, "version_modele": MODELE["version"],
            "version_api": VERSION_API, "hote": HOTE}


@app.get("/v1/model-info")
def model_info():
    m = MODELE["meta"]
    return {"version_modele": MODELE["version"], "algorithme": m["algorithme"],
            "r2_dh_test": m["r2_dh"], "marge_indicative": m["marge_p80"],
            "erreur_relative_mediane": m["erreur_relative_mediane"],
            "donnees": "simulees (voir rapport)"}


# ---------- fonctions avancees : fiabilite, diagnostic, prediction groupee ----------
_DOMAINE = {}


def domaine():
    """Statistiques agregees du jeu d'entrainement (src/generer_domaine.py)."""
    if not _DOMAINE:
        chemin = Path(__file__).resolve().parent / "domaine_entrainement.json"
        _DOMAINE.update(json.loads(chemin.read_text(encoding="utf-8")) if chemin.is_file() else {})
    return _DOMAINE


def predire_biens(biens):
    """Prix en DH pour une liste de biens (dict), en un seul appel au modele."""
    X, _ = construire(pd.DataFrame(biens))
    return np.exp(MODELE["m"].predict(X))


def evaluer_fiabilite(d):
    """Fiabilite du repere : densite d'exemples proches et position dans le domaine appris.

    Ce n'est pas une probabilite d'exactitude : c'est un signal sur la quantite
    d'exemples (simules) comparables vus par le modele."""
    dom = domaine()
    if not dom:
        return None
    n = dom["effectifs_ville_type"].get(d["ville"], {}).get(d["type_bien"], 0)
    t = dom["par_type"][d["type_bien"]]
    score, raisons = 100, []
    if n == 0:
        score -= 45; raisons.append(f"aucun {d['type_bien']} à {d['ville']} dans les données d'apprentissage")
    elif n < 20:
        score -= 30; raisons.append(f"peu d'exemples comparables ({n} {d['type_bien']}s à {d['ville']})")
    elif n < 50:
        score -= 12; raisons.append(f"exemples comparables en nombre moyen ({n})")
    else:
        raisons.append(f"{n} exemples comparables ({d['type_bien']}s à {d['ville']})")
    s = t["surface"]
    if d["surface"] < s["min"] or d["surface"] > s["max"]:
        score -= 35; raisons.append(f"surface hors de la plage apprise ({s['min']:.0f}–{s['max']:.0f} m²)")
    elif d["surface"] < s["p5"] or d["surface"] > s["p95"]:
        score -= 15; raisons.append("surface atypique pour ce type de bien")
    if d["age"] > t["age"]["max"]:
        score -= 15; raisons.append("bien plus ancien que tous les exemples appris")
    if d["surface"] / max(d["chambres"], 1) < 9:
        score -= 15; raisons.append("nombre de chambres élevé pour la surface")
    score = max(5, min(100, score))
    niveau = "élevée" if score >= 75 else "moyenne" if score >= 50 else "faible"
    return {"niveau": niveau, "score": score, "exemples_comparables": n, "raisons": raisons,
            "note": "Signal de couverture des données simulées, pas une garantie de prix."}


def diagnostic_shap(facteurs, seuil=2.0):
    """Transforme les contributions SHAP en atouts / points faibles lisibles."""
    phrases = {"Surface": "la surface", "Nombre de chambres": "le nombre de chambres",
               "Standing du quartier": "le standing du quartier", "Ancienneté du bien": "l'âge du bien",
               "Étage": "l'étage", "Équipements": "les équipements (jardin, parking, piscine)",
               "Ville renseignée": "la ville", "Type de bien renseigné": "le type de bien"}
    atouts, faibles = [], []
    for f in facteurs:
        v = f["impact_pct_approx"]
        if abs(v) < seuil:
            continue
        texte = f"{phrases.get(f['facteur'], f['facteur']).capitalize()} " + \
                (f"tire l'estimation vers le haut (≈ +{v:.0f} %)" if v > 0
                 else f"tire l'estimation vers le bas (≈ {v:.0f} %)")
        (atouts if v > 0 else faibles).append({"facteur": f["facteur"], "texte": texte,
                                               "impact_pct_approx": v})
    return atouts[:4], faibles[:4]


EXPLICATEUR_SHAP = None
def expliquer_bien(b: Bien):
    """Contributions SHAP en log-prix, regroupées en facteurs lisibles."""
    global EXPLICATEUR_SHAP
    try:
        import shap
        colonnes=pd.read_csv(BASE_DOCS.parent / ".." / "api" / "shap_background.csv").columns.tolist()
        fond=pd.read_csv(BASE_DOCS.parent / ".." / "api" / "shap_background.csv")
        if EXPLICATEUR_SHAP is None:
            # TreeExplainer : exact pour les arbres et ~1000x plus rapide que la methode par
            # permutation (0,01 s contre 16 s mesures, correlation 0,9999 des contributions)
            try:
                EXPLICATEUR_SHAP=shap.TreeExplainer(MODELE["m"],fond)
            except Exception:
                EXPLICATEUR_SHAP=shap.Explainer(MODELE["m"].predict,fond)
        X,_=construire(pd.DataFrame([b.model_dump()]))
        valeurs=EXPLICATEUR_SHAP(X[colonnes])
        contributions=valeurs.values[0]
        groupes={"Surface": ["surface","surface_par_chambre"], "Nombre de chambres":["chambres"],
            "Standing du quartier":["score_quartier"],"Ancienneté du bien":["age"],
            "Étage":["etage"],"Équipements":["jardin","parking","piscine","equipements"],
            "Ville renseignée":[x for x in colonnes if x.startswith("ville_")],
            "Type de bien renseigné":[x for x in colonnes if x.startswith("type_")]}
        detail=[]
        for lib,noms in groupes.items():
            effet=float(sum(contributions[colonnes.index(n)] for n in noms if n in colonnes))
            detail.append({"facteur":lib,"impact_pct_approx":round((np.exp(effet)-1)*100,1),"sens":"augmente" if effet>0 else "diminue" if effet<0 else "neutre"})
        detail.sort(key=lambda x:abs(x["impact_pct_approx"]),reverse=True)
        atouts, faiblesses = diagnostic_shap(detail)
        return {"prix_estime_dh":int(round(np.exp(float(MODELE["m"].predict(X)[0])))),
                "facteurs":detail, "atouts":atouts, "points_faibles":faiblesses,
                "fiabilite":evaluer_fiabilite(b.model_dump()),"methode":"SHAP sur log-prix, effets regroupés et convertis en variation relative approximative",
                "limite":"Explication du modèle entraîné sur données simulées; ne prouve pas les causes d'un prix réel."}
    except Exception:
        journal.exception("explication SHAP indisponible")
        raise HTTPException(503,"Explication indisponible pour le moment.")


@app.post("/v1/estimate/explanation")
def explication_estimation(b:Bien,u=Depends(utilisateur)):
    limiter("shap:%s"%u["id"],10)
    return expliquer_bien(b)


@app.post("/auth/register", status_code=201)
def inscription(i: Inscription, req: Request):
    limiter(ip(req), LIMITE_LOGIN)
    try:
        with db() as con:
            cur = con.execute("INSERT INTO users(email,nom,mdp_hash,role,actif,cree_le) "
                              "VALUES(?,?,?,?,1,?)",
                              (i.email.lower(), i.nom, hacher(i.mot_de_passe), "user",
                               maintenant()))
            uid = cur.lastrowid
    except sqlite3.IntegrityError:
        raise HTTPException(409, "un compte existe deja avec cet e-mail")
    journal.info("inscription user_id=%s", uid)
    auditer("inscription", uid, uid, req=req)
    return {"id": uid, "message": "compte cree"}


@app.post("/auth/login")
def connexion(c: Connexion, req: Request):
    limiter(ip(req), LIMITE_LOGIN)
    with db() as con:
        u = con.execute("SELECT * FROM users WHERE email=?", (c.email.lower(),)).fetchone()
    ok = verifier(c.mot_de_passe, u["mdp_hash"] if u else FAUX_HASH)
    if u is None or not ok or not u["actif"]:
        motif = "compte inconnu" if u is None else ("compte suspendu" if ok else "mot de passe incorrect")
        auditer("connexion_refusee", None, u["id"] if u else None,
                f"{masquer_email(c.email)} · {motif}", req, succes=False)
        raise HTTPException(401, "identifiants invalides")   # meme message dans tous les cas
    journal.info("connexion user_id=%s", u["id"])
    auditer("connexion", u["id"], u["id"], req=req)
    return {"access_token": creer_jeton(u), "token_type": "bearer", "role": u["role"],
            "nom": u["nom"], "expire_dans_s": DUREE_JETON_MIN * 60}


@app.get("/auth/me")
def moi(u=Depends(utilisateur)):
    return public(u)


@app.patch("/auth/me")
def modifier_profil(m: ProfilModif, req: Request, u=Depends(utilisateur)):
    changements = m.model_dump(exclude_none=True)
    if not changements:
        raise HTTPException(422, "aucune modification fournie")
    email = changements.pop("email", None)
    mot_de_passe = changements.pop("mot_de_passe_actuel", None)
    nouveau_mot_de_passe = changements.pop("mot_de_passe_nouveau", None)
    if email is not None or nouveau_mot_de_passe is not None:
        if not mot_de_passe or not verifier(mot_de_passe, u["mdp_hash"]):
            raise HTTPException(401, "mot de passe actuel invalide")
    if email is not None:
        changements["email"] = email.lower()
    if nouveau_mot_de_passe is not None:
        changements["mdp_hash"] = hacher(nouveau_mot_de_passe)
    if not changements:
        raise HTTPException(422, "aucune modification fournie")
    colonnes = ", ".join(f"{nom}=?" for nom in changements)
    try:
        with db() as con:
            con.execute(f"UPDATE users SET {colonnes} WHERE id=?",
                        (*changements.values(), u["id"]))
            maj = con.execute("SELECT * FROM users WHERE id=?", (u["id"],)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "un compte utilise deja cet e-mail")
    journal.info("profil modifie user_id=%s", u["id"])
    champs = sorted({"mot de passe" if k == "mdp_hash" else k for k in changements})
    auditer("mot_de_passe_modifie" if champs == ["mot de passe"] else "profil_modifie",
            u["id"], u["id"], "champs : " + ", ".join(champs), req)
    return public(maj)


@app.get("/v1/assistant/status")
def statut_assistant(u=Depends(utilisateur)):
    externe = bool(os.getenv("GROQ_API_KEY"))
    return {"configure": externe, "mode": "groq" if externe else "guides_locaux",
            "modele": GROQ_MODEL if externe else "Réponses extraites des guides locaux",
            "domaine": "immobilier", "documents": len(list(BASE_DOCS.glob("*.md")))}


def reponse_documentaire_locale(sources):
    """Reponse redigee a partir des passages trouves, sans nom de fichier dans le texte."""
    re = __import__("re")
    vus, points = set(), []
    for src in sources[:3]:
        t = re.sub(r"^#+\s*", "", src["extrait"], flags=re.M)
        t = re.sub(r"\*\*|__|`", "", t).strip()
        if t and t not in vus:
            vus.add(t); points.append(t)
    return "Voici ce que disent les guides à ce sujet :\n\n" + "\n\n".join(points)


@app.post("/v1/assistant/chat")
def discuter_assistant(q: QuestionAssistant, req: Request, u=Depends(utilisateur)):
    limiter("assistant:%s" % u["id"], 12)
    sources = rechercher_documents(q.message)
    if q.conversation_id is not None:
        with db() as con:
            conv = con.execute("SELECT id, projet FROM assistant_conversations WHERE id=? AND user_id=?",
                               (q.conversation_id, u["id"])).fetchone()
        if conv is None:
            raise HTTPException(404, "conversation introuvable")
        conv_id = q.conversation_id
        projet_en_cours = json.loads(conv["projet"]) if conv["projet"] else None
        if q.remplacer_depuis is not None:
            with db() as con:
                cible = con.execute("SELECT id FROM assistant_messages WHERE id=? AND conversation_id=? AND user_id=? "
                                    "AND role='user'", (q.remplacer_depuis, conv_id, u["id"])).fetchone()
                if cible is None:
                    raise HTTPException(404, "message introuvable")
                con.execute("DELETE FROM assistant_messages WHERE conversation_id=? AND user_id=? AND id>=?",
                            (conv_id, u["id"], q.remplacer_depuis))
                # le projet memorise est reconstruit a partir des messages restants
                restants = [r["contenu"] for r in con.execute(
                    "SELECT contenu FROM assistant_messages WHERE conversation_id=? AND role='user' ORDER BY id", (conv_id,))]
            projet_en_cours = None
            for ancien in restants:
                if assistant_achat.ressemble_a_un_projet(ancien, projet_en_cours):
                    projet_en_cours = assistant_achat.fusionner(projet_en_cours, assistant_achat.extraire_projet(ancien))
            with db() as con:
                con.execute("UPDATE assistant_conversations SET projet=? WHERE id=?",
                            (json.dumps(projet_en_cours, ensure_ascii=False) if projet_en_cours else "", conv_id))
    else:
        if q.remplacer_depuis is not None:
            raise HTTPException(422, "remplacer_depuis exige une conversation")
        projet_en_cours = None
    analyse = None
    if assistant_achat.ressemble_a_un_projet(q.message, projet_en_cours):
        projet = assistant_achat.fusionner(projet_en_cours, assistant_achat.extraire_projet(q.message))
        analyse = assistant_achat.analyser(projet, predire_biens, domaine)
    if q.conversation_id is None:
        titre = q.message[:80]
        if analyse:
            v = analyse["projet"]
            titre = "Projet : " + (v.get("type_bien") or "logement") + (" à " + v["ville"] if v.get("ville") else "")
        with db() as con:
            cur = con.execute("INSERT INTO assistant_conversations(user_id,titre,cree_le,modifie_le) VALUES(?,?,?,?)",
                (u["id"], titre, maintenant(), maintenant()))
            conv_id = cur.lastrowid
    system = ("Tu es ImmoAI, assistant spécialisé exclusivement dans l'immobilier au Maroc. "
        "Réponds en français, simplement. Utilise uniquement les extraits documentaires fournis. "
        "Si les extraits ne contiennent pas l'information demandée, dis exactement que tu n'as pas cette information dans tes documents et ne l'invente pas. "
        "Refuse poliment les questions sans lien immobilier. Ne fabrique aucun comparable, prix de marché, règle juridique ou conseil financier. "
        "Signale les données simulées et renvoie vers un professionnel pour les décisions juridiques/financières. "
        "Rédige une réponse naturelle et structurée. Ne cite JAMAIS le nom des documents, de fichiers ou de "
        "références entre crochets dans ta réponse : les sources sont affichées séparément à la fin.")
    mode = "guides_locaux"
    courant = reponse_conversation(q.message, u.get("nom")) if not sources else None
    if analyse:
        answer, mode, sources = assistant_achat.rediger(analyse), "assistant_achat", []
        with db() as con:
            con.execute("UPDATE assistant_conversations SET projet=? WHERE id=? AND user_id=?",
                        (json.dumps(analyse["projet"], ensure_ascii=False), conv_id, u["id"]))
    elif courant:
        answer, mode = courant, "conversation"
    elif not sources:
        answer = HORS_SUJET
        mode = "aucun_document"
    elif os.getenv("GROQ_API_KEY"):
        ctx = "\n\n".join("["+s["document"]+"] "+s["extrait"] for s in sources)
        try:
            answer = nettoyer_reponse(appeler_groq([{"role":"system","content":system+"\n\nDocuments:\n"+ctx},
                                   {"role":"user","content":q.message}]))
            mode = "groq"
        except HTTPException:
            journal.warning("assistant distant indisponible; repli sur les guides locaux")
            answer = reponse_documentaire_locale(sources)
    else:
        answer = reponse_documentaire_locale(sources)
    with db() as con:
        deja = [r["contenu"] for r in con.execute(
            "SELECT contenu FROM assistant_messages WHERE conversation_id=? AND user_id=? AND role='user'",
            (conv_id, u["id"]))]
    propositions = suivi.suggerer(q.message, answer, mode, analyse, rechercher_documents, deja + [q.message])
    with db() as con:
        question_id = con.execute("INSERT INTO assistant_messages(conversation_id,user_id,role,contenu,sources,cree_le) VALUES(?,?,?,?,?,?)",
                    (conv_id,u["id"],"user",q.message,"[]",maintenant())).lastrowid
        cur = con.execute("INSERT INTO assistant_messages(conversation_id,user_id,role,contenu,sources,donnees,suggestions,cree_le) VALUES(?,?,?,?,?,?,?,?)",
                    (conv_id,u["id"],"assistant",answer,json.dumps(sources,ensure_ascii=False),
                     json.dumps(analyse,ensure_ascii=False) if analyse else "",
                     json.dumps(propositions,ensure_ascii=False),maintenant()))
        message_id = cur.lastrowid
        con.execute("UPDATE assistant_conversations SET modifie_le=? WHERE id=? AND user_id=?",
                    (maintenant(),conv_id,u["id"]))
    return {"conversation_id":conv_id,"reponse":answer,
            "sources":list(dict.fromkeys(s["titre"] for s in sources)),"mode":mode,"analyse":analyse,
            "suggestions":propositions,"message_id":message_id,"question_id":question_id}


@app.get("/v1/assistant/conversations")
def historique_assistant(u=Depends(utilisateur)):
    with db() as con:
        rows=con.execute("SELECT id,titre,cree_le,modifie_le,epinglee,favori FROM assistant_conversations "
                         "WHERE user_id=? ORDER BY epinglee DESC, modifie_le DESC LIMIT 100",(u["id"],)).fetchall()
    return [{**dict(r), "epinglee": bool(r["epinglee"]), "favori": bool(r["favori"])} for r in rows]


@app.get("/v1/assistant/conversations/{conversation_id}")
def lire_conversation_assistant(conversation_id:int,u=Depends(utilisateur)):
    with db() as con:
        conv=con.execute("SELECT id FROM assistant_conversations WHERE id=? AND user_id=?",(conversation_id,u["id"])).fetchone()
        if not conv: raise HTTPException(404,"conversation introuvable")
        rows=con.execute("SELECT id,role,contenu,sources,donnees,suggestions,avis,cree_le FROM assistant_messages WHERE conversation_id=? AND user_id=? ORDER BY id",(conversation_id,u["id"])).fetchall()
    def titres(brut):                               # titres lisibles, sans doublon
        return list(dict.fromkeys(x.get("titre") or titre_guide(x.get("document", "")) if isinstance(x, dict) else x
                                  for x in json.loads(brut)))
    return [{"id":r["id"],"role":r["role"],"contenu":r["contenu"],"sources":titres(r["sources"]),"cree_le":r["cree_le"],
             "analyse":json.loads(r["donnees"]) if r["donnees"] else None,
             "suggestions":json.loads(r["suggestions"] or "[]"),"avis":r["avis"]} for r in rows]


class Avis(BaseModel):
    model_config = ConfigDict(extra="forbid")
    note: Literal[-1, 0, 1]


@app.post("/v1/assistant/messages/{mid}/avis")
def noter_reponse(mid: int, a: Avis, u=Depends(utilisateur)):
    """Pouce haut / bas sur une reponse du copilote (0 = retirer son avis)."""
    with db() as con:
        cur = con.execute("UPDATE assistant_messages SET avis=? WHERE id=? AND user_id=? AND role='assistant'",
                          (a.note, mid, u["id"]))
    if cur.rowcount == 0:
        raise HTTPException(404, "message introuvable")
    return {"id": mid, "avis": a.note}


# ---------- estimation et historique (utilisateur connecte) ----------
@app.post("/v1/estimate", response_model=Estimation)
def estimer(b: Bien, u=Depends(utilisateur)):
    limiter("u%s" % u["id"], LIMITE_ESTIMATIONS)
    d = b.model_dump()
    X, _ = construire(pd.DataFrame([d]))          # meme fonction qu'a l'entrainement
    prix = float(np.exp(MODELE["m"].predict(X)[0]))
    marge = float(MODELE["meta"]["marge_p80"])
    p = int(round(prix / 1000) * 1000)
    bas = int(round(prix * (1 - marge) / 1000) * 1000)
    haut = int(round(prix * (1 + marge) / 1000) * 1000)
    with db() as con:
        cur = con.execute("INSERT INTO estimations(user_id,ville,type_bien,entrees,prix,bas,"
                          "haut,version_modele,cree_le) VALUES(?,?,?,?,?,?,?,?,?)",
                          (u["id"], b.ville, b.type_bien, json.dumps(d), p, bas, haut,
                           MODELE["version"], maintenant()))
        eid = cur.lastrowid
    journal.info("estimation id=%s user_id=%s modele=%s", eid, u["id"], MODELE["version"])
    return Estimation(id=eid, prix=p, bas=bas, haut=haut, marge=round(marge, 4),
                      version_modele=MODELE["version"], prix_m2=int(round(p / b.surface)),
                      fiabilite=evaluer_fiabilite(d), coherence=verifier_coherence(d, domaine()))


def construire_pdf(lignes):
    """Génère des pages A4 en Helvetica/WinAnsi sans bibliothèque externe."""
    pages = [lignes[i:i + 44] for i in range(0, len(lignes), 44)] or [[]]
    objets = [b"", b"", b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>"]
    pages_refs = []
    for lignes_page in pages:
        page_id = len(objets) + 1
        contenu_id = page_id + 1
        pages_refs.append(page_id)
        commandes = ["BT", "/F1 10 Tf", "50 790 Td"]
        for index, texte in enumerate(lignes_page):
            brut = texte.encode("cp1252", errors="replace")
            commandes.append("<%s> Tj" % brut.hex().upper())
            if index != len(lignes_page) - 1:
                commandes.append("0 -16 Td")
        commandes.append("ET")
        contenu = "\n".join(commandes).encode("ascii")
        objets.append(("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
                       "/Resources << /Font << /F1 3 0 R >> >> /Contents %d 0 R >>" % contenu_id).encode())
        objets.append(b"<< /Length %d >>\nstream\n%s\nendstream" % (len(contenu), contenu))
    objets[0] = b"<< /Type /Catalog /Pages 2 0 R >>"
    objets[1] = ("<< /Type /Pages /Kids [%s] /Count %d >>" %
                 (" ".join(f"{ref} 0 R" for ref in pages_refs), len(pages_refs))).encode()
    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets = [0]
    for numero, objet in enumerate(objets, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{numero} 0 obj\n".encode())
        pdf.extend(objet)
        pdf.extend(b"\nendobj\n")
    xref = len(pdf)
    pdf.extend(f"xref\n0 {len(objets) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objets) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


def construire_pdf_rapport(estimation, entrees):
    """Construit une fiche A4 hiérarchisée sans dépendance PDF externe."""
    commandes = []

    def rectangle(x, y, largeur, hauteur, couleur):
        commandes.append("q %.3f %.3f %.3f rg %s %s %s %s re f Q" %
                         (*couleur, x, y, largeur, hauteur))

    def texte(x, y, taille, valeur, couleur=(0.12, 0.16, 0.25), gras=False):
        brut = str(valeur).encode("cp1252", errors="replace").hex().upper()
        police = "/F2" if gras else "/F1"
        commandes.append("BT %s %s Tf %.3f %.3f %.3f rg %s %s Td <%s> Tj ET" %
                         (police, taille, *couleur, x, y, brut))

    navy, indigo, teal = (0.10, 0.13, 0.29), (0.31, 0.27, 0.81), (0.08, 0.62, 0.58)
    pale, muted = (0.95, 0.96, 0.99), (0.38, 0.42, 0.50)
    prix_m2 = round(estimation["prix"] / max(1, entrees["surface"]))
    equipements = [nom for cle, nom in (("jardin", "Jardin"), ("parking", "Parking"),
                                         ("piscine", "Piscine")) if entrees.get(cle)]

    rectangle(0, 632, 595, 210, navy); rectangle(0, 624, 595, 8, teal)
    texte(48, 795, 11, "IMMOAI MAROC  /  ESTIMATION IMMOBILIERE", (1, 1, 1), True)
    texte(48, 751, 26, "Rapport d'estimation", (1, 1, 1), True)
    texte(48, 718, 15, "%s  -  %s" % (entrees["type_bien"].capitalize(), entrees["ville"]), (0.88, 0.90, 1))
    texte(48, 677, 10, "Emis le %s  |  Reference #%s" % (estimation["cree_le"][:10], estimation["id"]), (0.78, 0.81, 0.91))

    rectangle(40, 405, 515, 190, pale)
    texte(62, 561, 11, "PRIX ESTIMATIF INDICATIF", indigo, True)
    texte(62, 516, 31, "%s DH" % f"{estimation['prix']:,}".replace(",", " "), navy, True)
    rectangle(62, 480, 471, 1, (0.84, 0.86, 0.91))
    texte(62, 453, 10, "FOURCHETTE INDICATIVE", muted, True)
    texte(62, 430, 14, "%s  -  %s DH" % (f"{estimation['bas']:,}".replace(",", " "),
                                           f"{estimation['haut']:,}".replace(",", " ")), navy, True)
    texte(350, 453, 10, "PRIX ESTIME AU M2", muted, True)
    texte(350, 430, 14, "%s DH/m2" % f"{prix_m2:,}".replace(",", " "), navy, True)

    texte(48, 363, 15, "Caracteristiques declarees", navy, True)
    rectangle(48, 350, 499, 1, (0.84, 0.86, 0.91))
    texte(50, 323, 10, "Surface", muted); texte(50, 302, 12, "%s m2" % entrees["surface"], navy, True)
    texte(225, 323, 10, "Chambres", muted); texte(225, 302, 12, str(entrees["chambres"]), navy, True)
    texte(400, 323, 10, "Standing du quartier", muted); texte(400, 302, 12, "%s / 10" % entrees["score_quartier"], navy, True)
    texte(50, 270, 10, "Age du bien", muted); texte(50, 249, 12, "%s ans" % entrees["age"], navy, True)
    texte(225, 270, 10, "Etage", muted); texte(225, 249, 12, str(entrees["etage"]), navy, True)
    texte(400, 270, 10, "Equipements", muted); texte(400, 249, 11, ", ".join(equipements) if equipements else "Aucun declare", navy, True)

    rectangle(40, 89, 515, 116, (0.94, 0.97, 0.97))
    texte(58, 180, 11, "A propos de ce resultat", teal, True)
    texte(58, 157, 9, "Estimation pedagogique fondee sur des donnees simulees; elle ne decrit pas une transaction reelle.", muted)
    texte(58, 140, 9, "La fourchette est un repere statistique du modele, pas une garantie ni une expertise immobiliere.", muted)
    texte(58, 123, 9, "Les prix et rendements ne constituent pas un conseil financier. Verifiez les informations sur place.", muted)
    texte(48, 62, 9, "Modele %s  |  Document prive destine au compte proprietaire" % estimation["version_modele"], muted)

    contenu = "\n".join(commandes).encode("ascii")
    objets = [b"<< /Type /Catalog /Pages 2 0 R >>", b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
              b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
              b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
              b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
              b"<< /Length %d >>\nstream\n%s\nendstream" % (len(contenu), contenu)]
    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n"); offsets = [0]
    for numero, objet in enumerate(objets, start=1):
        offsets.append(len(pdf)); pdf.extend(f"{numero} 0 obj\n".encode()); pdf.extend(objet); pdf.extend(b"\nendobj\n")
    xref = len(pdf); pdf.extend(f"xref\n0 {len(objets) + 1}\n0000000000 65535 f \n".encode())
    for offset in offsets[1:]: pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(f"trailer\n<< /Size {len(objets) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode())
    return bytes(pdf)


@app.get("/v1/reports/estimations/{eid}.pdf")
def rapport_estimation(eid: int, u=Depends(utilisateur)):
    with db() as con:
        estimation = con.execute("SELECT * FROM estimations WHERE id=? AND user_id=?",
                                  (eid, u["id"])).fetchone()
    if estimation is None:
        raise HTTPException(404, "estimation introuvable")
    entrees = json.loads(estimation["entrees"])
    noter_rapport(u["id"], "pdf", f"Rapport PDF · {estimation['type_bien']} à {estimation['ville']}",
                  f"/v1/reports/estimations/{eid}.pdf")
    return Response(construire_pdf_rapport(estimation, entrees), media_type="application/pdf",
                    headers={"Content-Disposition":
                             f'attachment; filename="immoai-estimation-{eid}.pdf"',
                             "Cache-Control": "private, no-store",
                             "X-Content-Type-Options": "nosniff"})


@app.get("/v1/history")
def historique(limite: int = Query(50, ge=1, le=200), u=Depends(utilisateur)):
    with db() as con:
        rows = con.execute("SELECT * FROM estimations WHERE user_id=? ORDER BY id DESC LIMIT ?",
                           (u["id"], limite)).fetchall()
    return [ligne(r) for r in rows]


@app.get("/v1/history/compare")
def comparer(ids: str = Query(..., description="ex : 3,5,8"), u=Depends(utilisateur)):
    try:
        liste = [int(x) for x in ids.split(",")]
    except ValueError:
        raise HTTPException(422, "ids doit etre une liste d'entiers separes par des virgules")
    if not 2 <= len(liste) <= 5:
        raise HTTPException(422, "comparez entre 2 et 5 estimations")
    marques = ",".join("?" * len(liste))
    with db() as con:
        rows = con.execute("SELECT * FROM estimations WHERE user_id=? AND id IN (%s)" % marques,
                           (u["id"], *liste)).fetchall()
    if len(rows) != len(set(liste)):
        raise HTTPException(404, "estimation introuvable")
    items = [ligne(r) for r in sorted(rows, key=lambda r: liste.index(r["id"]))]
    cle = ",".join(str(i) for i in sorted(set(liste)))
    titre = " / ".join(f"{it['type_bien']} {it['ville']}" for it in items)[:150]
    with db() as con:
        con.execute("INSERT INTO comparaisons(user_id,ids,titre,cree_le) VALUES(?,?,?,?) "
                    "ON CONFLICT(user_id,ids) DO UPDATE SET cree_le=excluded.cree_le",
                    (u["id"], cle, titre, maintenant()))
    base = items[0]["prix"]
    for it in items:
        it["ecart_vs_premier_pct"] = round(100 * (it["prix"] - base) / base, 1)
    return items


@app.delete("/v1/history/{eid}", status_code=204)
def supprimer(eid: int, u=Depends(utilisateur)):
    with db() as con:
        cur = con.execute("DELETE FROM estimations WHERE id=? AND user_id=?", (eid, u["id"]))
    if cur.rowcount == 0:
        raise HTTPException(404, "estimation introuvable")


@app.get("/v1/history/budget")
def rechercher_budget(max_dh: int = Query(..., ge=0), u=Depends(utilisateur)):
    """Recherche uniquement dans les estimations de l'utilisateur, jamais dans de fausses annonces."""
    with db() as con:
        rows=con.execute("SELECT * FROM estimations WHERE user_id=? AND prix<=? ORDER BY prix DESC LIMIT 100",
                         (u["id"],max_dh)).fetchall()
    return [ligne(r) for r in rows]


@app.get("/v1/market/simulated")
def marche_simule(ville: Optional[str] = None, type_bien: Optional[str] = None,
                  u=Depends(utilisateur)):
    chemin=Path(__file__).resolve().parent / "marche_simule.json"
    if not chemin.is_file(): raise HTTPException(503,"statistiques simulées indisponibles")
    data=json.loads(chemin.read_text(encoding="utf-8"))
    m2 = domaine().get("prix_m2_median", {})          # prix median au m2, par ville et par type
    for v in data["villes"]:
        v["prix_m2_median"] = round(m2.get(v["ville"], {}).get("tous", 0))
        for t in v.get("par_type", []):
            t["prix_m2_median"] = round(m2.get(v["ville"], {}).get(t["type_bien"], 0)) or None
    if ville:
        item=next((v for v in data["villes"] if v["ville"].casefold()==ville.casefold()),None)
        if item is None: raise HTTPException(404,"ville inconnue")
        if type_bien:
            item={**item,"par_type":[x for x in item["par_type"] if x["type_bien"]==type_bien]}
        data={**data,"villes":[item]}
    return data


@app.get("/v1/summary")
def resume_utilisateur(u=Depends(utilisateur)):
    with db() as con:
        count=con.execute("SELECT COUNT(*) n FROM estimations WHERE user_id=?",(u["id"],)).fetchone()["n"]
        last=con.execute("SELECT * FROM estimations WHERE user_id=? ORDER BY id DESC LIMIT 1",(u["id"],)).fetchone()
        fav=con.execute("SELECT COUNT(*) n FROM favoris WHERE user_id=?",(u["id"],)).fetchone()["n"]
        dossiers=con.execute("SELECT COUNT(*) n FROM dossiers WHERE user_id=?",(u["id"],)).fetchone()["n"]
        notes=con.execute("SELECT COUNT(*) n FROM notes WHERE user_id=?",(u["id"],)).fetchone()["n"]
    return {"estimations":count,"derniere_estimation":ligne(last) if last else None,
            "favoris":fav,"dossiers":dossiers,"notes":notes}


@app.get("/v1/favoris")
def lister_favoris(u=Depends(utilisateur)):
    with db() as con:
        rows=con.execute("SELECT e.* FROM estimations e JOIN favoris f ON f.estimation_id=e.id WHERE f.user_id=? AND e.user_id=? ORDER BY f.id DESC",(u["id"],u["id"])).fetchall()
    return [ligne(r) for r in rows]


@app.post("/v1/favoris/{eid}",status_code=201)
def ajouter_favori(eid:int,u=Depends(utilisateur)):
    with db() as con:
        own=con.execute("SELECT 1 FROM estimations WHERE id=? AND user_id=?",(eid,u["id"])).fetchone()
        if not own: raise HTTPException(404,"estimation introuvable")
        con.execute("INSERT OR IGNORE INTO favoris(user_id,estimation_id,cree_le) VALUES(?,?,?)",(u["id"],eid,maintenant()))
    return {"statut":"ajouté"}


@app.delete("/v1/favoris/{eid}",status_code=204)
def supprimer_favori(eid:int,u=Depends(utilisateur)):
    with db() as con:
        con.execute("DELETE FROM favoris WHERE user_id=? AND estimation_id=?",(u["id"],eid))


@app.get("/v1/dossiers")
def lister_dossiers(u=Depends(utilisateur)):
    with db() as con:
        rows=con.execute("SELECT d.*, (SELECT COUNT(*) FROM notes n WHERE n.dossier_id=d.id AND n.user_id=d.user_id) notes FROM dossiers d WHERE user_id=? ORDER BY id DESC",(u["id"],)).fetchall()
    return [dict(r) for r in rows]


@app.delete("/v1/assistant/conversations/{conversation_id}", status_code=204)
def supprimer_conversation_assistant(conversation_id: int, u=Depends(utilisateur)):
    with db() as con:
        existe = con.execute("SELECT 1 FROM assistant_conversations WHERE id=? AND user_id=?",
                             (conversation_id, u["id"])).fetchone()
        if existe is None:
            raise HTTPException(404, "conversation introuvable")
        con.execute("DELETE FROM assistant_messages WHERE conversation_id=? AND user_id=?",
                    (conversation_id, u["id"]))
        con.execute("DELETE FROM assistant_conversations WHERE id=? AND user_id=?",
                    (conversation_id, u["id"]))


@app.post("/v1/dossiers",status_code=201)
def creer_dossier(d:NomDossier,u=Depends(utilisateur)):
    try:
        with db() as con:
            cur=con.execute("INSERT INTO dossiers(user_id,nom,cree_le) VALUES(?,?,?)",(u["id"],d.nom.strip(),maintenant()))
            return {"id":cur.lastrowid,"nom":d.nom.strip()}
    except sqlite3.IntegrityError: raise HTTPException(409,"ce dossier existe déjà")


@app.delete("/v1/dossiers/{did}",status_code=204)
def supprimer_dossier(did:int,u=Depends(utilisateur)):
    with db() as con:
        con.execute("UPDATE notes SET dossier_id=NULL WHERE dossier_id=? AND user_id=?",(did,u["id"]))
        cur=con.execute("DELETE FROM dossiers WHERE id=? AND user_id=?",(did,u["id"]))
        if not cur.rowcount: raise HTTPException(404,"dossier introuvable")


@app.get("/v1/notes")
def lister_notes(u=Depends(utilisateur)):
    with db() as con:
        rows=con.execute("SELECT * FROM notes WHERE user_id=? ORDER BY modifie_le DESC",(u["id"],)).fetchall()
    return [dict(r) for r in rows]


@app.post("/v1/notes",status_code=201)
def creer_note(n:NotePerso,u=Depends(utilisateur)):
    with db() as con:
        if n.estimation_id is not None and not con.execute("SELECT 1 FROM estimations WHERE id=? AND user_id=?",(n.estimation_id,u["id"])).fetchone(): raise HTTPException(404,"estimation introuvable")
        if n.dossier_id is not None and not con.execute("SELECT 1 FROM dossiers WHERE id=? AND user_id=?",(n.dossier_id,u["id"])).fetchone(): raise HTTPException(404,"dossier introuvable")
        cur=con.execute("INSERT INTO notes(user_id,estimation_id,dossier_id,contenu,cree_le,modifie_le) VALUES(?,?,?,?,?,?)",(u["id"],n.estimation_id,n.dossier_id,n.contenu,maintenant(),maintenant()))
    return {"id":cur.lastrowid,"contenu":n.contenu}


@app.delete("/v1/notes/{nid}",status_code=204)
def supprimer_note(nid:int,u=Depends(utilisateur)):
    with db() as con:
        cur=con.execute("DELETE FROM notes WHERE id=? AND user_id=?",(nid,u["id"]))
        if not cur.rowcount: raise HTTPException(404,"note introuvable")


# ---------- administration ----------
@app.get("/admin/users")
def lister_users(a=Depends(admin)):
    with db() as con:
        rows = con.execute("SELECT * FROM users ORDER BY id").fetchall()
        compteurs = {}
        for cle, table in (("estimations", "estimations"), ("conversations", "assistant_conversations"),
                           ("projets", "projets"), ("documents", "documents_analyses")):
            for r in con.execute(f"SELECT user_id, COUNT(*) n FROM {table} GROUP BY user_id"):
                compteurs.setdefault(r["user_id"], {})[cle] = r["n"]
        connexions = {r["acteur_id"]: r["d"] for r in con.execute(
            "SELECT acteur_id, MAX(cree_le) d FROM audit WHERE action='connexion' GROUP BY acteur_id")}
    vide = {"estimations": 0, "conversations": 0, "projets": 0, "documents": 0}
    return [{**public(r), "activite": {**vide, **compteurs.get(r["id"], {})},
             "derniere_connexion": connexions.get(r["id"])} for r in rows]


@app.get("/admin/activite")
def activite_plateforme(jours: int = Query(30, ge=7, le=90), a=Depends(admin)):
    """Activite quotidienne de la plateforme (inscriptions, estimations, questions au copilote)."""
    debut = (datetime.now(timezone.utc) - timedelta(days=jours - 1)).date()
    serie = {(debut + timedelta(days=i)).isoformat(): {"inscriptions": 0, "estimations": 0, "questions": 0}
             for i in range(jours)}
    requetes = (("inscriptions", "SELECT substr(cree_le,1,10) j, COUNT(*) n FROM users WHERE cree_le>=? GROUP BY j"),
                ("estimations", "SELECT substr(cree_le,1,10) j, COUNT(*) n FROM estimations WHERE cree_le>=? GROUP BY j"),
                ("questions", "SELECT substr(cree_le,1,10) j, COUNT(*) n FROM assistant_messages "
                              "WHERE role='user' AND cree_le>=? GROUP BY j"))
    with db() as con:
        for cle, sql in requetes:
            for r in con.execute(sql, (debut.isoformat(),)):
                if r["j"] in serie:
                    serie[r["j"]][cle] = r["n"]
        usage = {cle: con.execute(f"SELECT COUNT(*) n FROM {t}").fetchone()["n"] for cle, t in (
            ("estimations", "estimations"), ("conversations", "assistant_conversations"),
            ("projets", "projets"), ("simulations", "simulations"), ("comparaisons", "comparaisons"),
            ("documents", "documents_analyses"), ("rapports", "rapports"))}
        actifs_7j = con.execute("SELECT COUNT(DISTINCT acteur_id) n FROM audit WHERE action='connexion' "
                                "AND cree_le>=?", ((datetime.now(timezone.utc) - timedelta(days=7)).isoformat(),)
                                ).fetchone()["n"]
    return {"jours": [{"date": j, **v} for j, v in serie.items()], "usage": usage, "actifs_7j": actifs_7j}


@app.patch("/admin/users/{uid}")
def modifier_user(uid: int, m: Modif, req: Request, a=Depends(admin)):
    if uid == a["id"] and (m.actif is False or m.role == "user"):
        raise HTTPException(400, "vous ne pouvez pas retirer vos propres droits")
    with db() as con:
        avant = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
        if avant is None:
            raise HTTPException(404, "utilisateur introuvable")
        if m.actif is not None:
            con.execute("UPDATE users SET actif=? WHERE id=?", (int(m.actif), uid))
        if m.role is not None:
            con.execute("UPDATE users SET role=? WHERE id=?", (m.role, uid))
        u = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    journal.info("admin user_id=%s a modifie user_id=%s", a["id"], uid)
    if m.actif is not None and bool(m.actif) != bool(avant["actif"]):
        auditer("compte_reactive" if m.actif else "compte_suspendu", a["id"], uid, req=req)
    if m.role is not None and m.role != avant["role"]:
        auditer("role_modifie", a["id"], uid, f"{avant['role']} → {m.role}", req)
    return public(u)


@app.get("/admin/stats")
def stats(a=Depends(admin)):
    with db() as con:
        nu = con.execute("SELECT COUNT(*) n FROM users").fetchone()["n"]
        ne = con.execute("SELECT COUNT(*) n FROM estimations").fetchone()["n"]
        moy = con.execute("SELECT CAST(AVG(prix) AS INTEGER) m FROM estimations").fetchone()["m"]
        villes = con.execute("SELECT ville, COUNT(*) n, CAST(AVG(prix) AS INTEGER) prix_moyen "
                             "FROM estimations GROUP BY ville ORDER BY n DESC").fetchall()
    return {"utilisateurs": nu, "estimations": ne, "prix_moyen": moy,
            "par_ville": [dict(v) for v in villes], "modele": MODELE["version"]}


@app.get("/admin/monitor")
def supervision(a=Depends(admin)):
    try:
        with db() as con:
            dernier = con.execute("SELECT cree_le FROM estimations ORDER BY id DESC LIMIT 1").fetchone()
            nb_estimations = con.execute("SELECT COUNT(*) n FROM estimations").fetchone()["n"]
        base = {"statut": "ok", "nb_estimations": nb_estimations,
                "derniere_estimation": dernier["cree_le"] if dernier else None}
    except sqlite3.Error:
        base = {"statut": "erreur", "nb_estimations": None, "derniere_estimation": None}
    meta = MODELE.get("meta", {})
    fichier_prefect = Path(__file__).resolve().parent.parent / "reports" / "prefect" / "metrics.json"
    derniere_evaluation = None
    if fichier_prefect.is_file():
        try:
            derniere_evaluation = json.loads(fichier_prefect.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            pass
    return {
        "api": {"statut": "ok", "version": VERSION_API, "hote": HOTE,
                "uptime_s": int(time.time() - DEMARRAGE)},
        "base": base,
        "modele": {"charge": "m" in MODELE, "version": MODELE.get("version"),
                   "algorithme": meta.get("algorithme"), "r2_dh": meta.get("r2_dh"),
                   "donnees": "simulees"},
        "pipeline": {"derniere_evaluation_locale": derniere_evaluation,
                     "drift": {"statut": "non_configure",
                               "detail": "Aucune référence de drift en production n'est configurée."}},
        "erreurs_api": list(ERREURS_API)[-20:],
        "assistant_configure": bool(os.getenv("GROQ_API_KEY")),
        "assistant_avis": _avis_assistant(),
    }


def _avis_assistant():
    try:
        with db() as con:
            r = con.execute("SELECT SUM(avis=1) pos, SUM(avis=-1) neg FROM assistant_messages WHERE role='assistant'").fetchone()
        pos, neg = r["pos"] or 0, r["neg"] or 0
        return {"positifs": pos, "negatifs": neg,
                "satisfaction_pct": round(100 * pos / (pos + neg)) if pos + neg else None}
    except sqlite3.Error:
        return None


@app.post("/admin/model/reload")
def recharger(req: Request, a=Depends(admin)):
    charger_modele()
    auditer("modele_recharge", a["id"], details=MODELE["version"], req=req)
    journal.info("modele recharge par user_id=%s : %s", a["id"], MODELE["version"])
    return {"version_modele": MODELE["version"]}


# ---------- fonctionnalites avancees de l'espace utilisateur ----------
VARIABLES_SENSIBILITE = {
    "surface": "Surface (m²)", "age": "Âge du bien (années)", "score_quartier": "Standing du quartier (1 à 10)",
    "etage": "Étage", "chambres": "Chambres", "jardin": "Jardin", "parking": "Parking",
    "piscine": "Piscine",
}


class DemandeSensibilite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    bien: Bien
    variable: Literal[tuple(VARIABLES_SENSIBILITE)]


def grille(variable, d):
    if variable == "surface":
        bas, haut = max(10, d["surface"] * 0.5), min(2000, d["surface"] * 1.6)
        # la valeur du bien fait toujours partie de la grille (point de repere sur la courbe)
        return sorted({int(round(x)) for x in np.linspace(bas, haut, 15)} | {int(round(d["surface"]))})
    base = {"age": list(range(0, 61, 5)), "score_quartier": list(range(1, 11)),
            "etage": list(range(0, 11)), "chambres": list(range(1, 9))}.get(variable, [0, 1])
    return sorted(set(base) | {int(d[variable])})


@app.post("/v1/estimate/sensibilite")
def sensibilite(q: DemandeSensibilite, u=Depends(utilisateur)):
    """Courbe « et si ? » : une seule caracteristique varie, rien n'est enregistre."""
    limiter("sens:%s" % u["id"], LIMITE_ESTIMATIONS)
    d = q.bien.model_dump()
    valeurs = grille(q.variable, d)
    prix = predire_biens([{**d, q.variable: v} for v in valeurs])
    actuel = float(predire_biens([d])[0])
    return {"variable": q.variable, "libelle": VARIABLES_SENSIBILITE[q.variable],
            "valeur_actuelle": d[q.variable], "prix_actuel": int(round(actuel, -3)),
            "points": [{"valeur": v, "prix": int(round(float(p), -3)),
                        "ecart_pct": round(100 * (float(p) - actuel) / actuel, 1)}
                       for v, p in zip(valeurs, prix)],
            "limite": "Comportement du modèle sur données simulées ; ne prédit pas l'effet d'une rénovation réelle."}


@app.get("/v1/budget/potentiel")
def potentiel_budget(budget: int = Query(..., ge=100_000, le=100_000_000),
                     type_bien: Literal[tuple(TYPES)] = "appartement",
                     score_quartier: int = Query(5, ge=1, le=10),
                     age: int = Query(10, ge=0, le=150), u=Depends(utilisateur)):
    """« Que puis-je viser avec X DH ? » : surface estimee accessible par ville pour un profil type.
    Ce sont des profils simules calcules par le modele, jamais des annonces."""
    limiter("budget:%s" % u["id"], LIMITE_ESTIMATIONS)
    dom = domaine()["par_type"][type_bien]
    m2_ch = dom["m2_par_chambre_median"]
    surfaces = list(range(15, int(min(2000, dom["surface"]["max"] * 1.3)) + 1, 5))
    biens = []
    for v in VILLES:
        for s in surfaces:
            biens.append({"ville": v, "type_bien": type_bien, "surface": s,
                          "chambres": int(min(8, max(1, round(s / m2_ch)))),
                          "score_quartier": score_quartier, "age": age,
                          "etage": 2 if type_bien in ("appartement", "studio") else 0,
                          "jardin": int(dom["taux_jardin"] >= .5), "parking": int(dom["taux_parking"] >= .5),
                          "piscine": int(dom["taux_piscine"] >= .5)})
    prix = predire_biens(biens)
    resultats = []
    for i, v in enumerate(VILLES):
        bloc = prix[i * len(surfaces):(i + 1) * len(surfaces)]
        ok = [k for k, p in enumerate(bloc) if p <= budget]
        if not ok:
            resultats.append({"ville": v, "accessible": False, "surface_max": None,
                              "prix_estime": int(round(float(bloc[0]), -3)), "prix_m2": None})
            continue
        k = max(ok); s = surfaces[k]; b = biens[i * len(surfaces) + k]
        resultats.append({"ville": v, "accessible": True, "surface_max": s, "chambres": b["chambres"],
                          "au_plafond": k == len(surfaces) - 1,
                          "prix_estime": int(round(float(bloc[k]), -3)),
                          "prix_m2": int(round(float(bloc[k]) / s)),
                          "hors_domaine": s > dom["surface"]["p95"],
                          "exemples_comparables": domaine()["effectifs_ville_type"][v][type_bien]})
    resultats.sort(key=lambda r: (r["surface_max"] or 0), reverse=True)
    return {"budget": budget, "type_bien": type_bien,
            "profil": {"score_quartier": score_quartier, "age": age,
                       "chambres": f"≈ 1 chambre pour {m2_ch:.0f} m²"},
            "villes": resultats,
            "avertissement": "Profils types calculés par le modèle sur données simulées : ce ne sont ni des annonces ni des prix de marché."}


def _cle_bien(entrees):
    return json.dumps(entrees, sort_keys=True)


@app.get("/v1/history/suivi")
def suivi_estimations(u=Depends(utilisateur)):
    """Regroupe les estimations d'un meme bien et le re-estime avec le modele actuel."""
    with db() as con:
        rows = con.execute("SELECT * FROM estimations WHERE user_id=? ORDER BY id",
                           (u["id"],)).fetchall()
    groupes = {}
    for r in rows:
        it = ligne(r)
        groupes.setdefault(_cle_bien(it["entrees"]), []).append(it)
    biens = [g[0]["entrees"] for g in groupes.values()]
    actuels = predire_biens(biens) if biens else []
    sortie = []
    for (cle, g), p in zip(groupes.items(), actuels):
        maintenant_prix = int(round(float(p), -3))
        premier = g[0]["prix"]
        sortie.append({"bien": g[0]["entrees"], "nb_estimations": len(g),
                       "serie": [{"id": x["id"], "date": x["date"], "prix": x["prix"],
                                  "version_modele": x["version_modele"]} for x in g],
                       "reestimation": {"prix": maintenant_prix, "version_modele": MODELE["version"],
                                        "ecart_vs_premiere_pct": round(100 * (maintenant_prix - premier) / premier, 1)}})
    sortie.sort(key=lambda s: s["serie"][-1]["date"], reverse=True)
    return {"biens": sortie,
            "note": "Évolution de l'estimation du modèle (versions, saisies), pas une évolution du marché."}


def _psi(attendu, observe):
    a = np.clip(np.asarray(attendu, float), 1e-4, None); o = np.clip(np.asarray(observe, float), 1e-4, None)
    return float(np.sum((o - a) * np.log(o / a)))


@app.get("/admin/drift")
def derive_donnees(fenetre: int = Query(200, ge=10, le=5000), a=Depends(admin)):
    """Surveillance de derive : saisies recentes des utilisateurs vs donnees d'entrainement.
    PSI > 0,2 ou ecart de moyenne > 0,5 ecart-type = alerte."""
    ref = domaine().get("reference_drift")
    if not ref:
        raise HTTPException(503, "référence de dérive absente")
    with db() as con:
        rows = con.execute("SELECT entrees FROM estimations ORDER BY id DESC LIMIT ?", (fenetre,)).fetchall()
    if len(rows) < 30:
        return {"statut": "insuffisant", "observations": len(rows),
                "detail": "Au moins 30 estimations sont nécessaires pour un test de dérive."}
    df = pd.DataFrame([json.loads(r["entrees"]) for r in rows])
    variables = []
    for c in ["surface", "chambres", "score_quartier", "age", "etage"]:
        r = ref[c]; bords = np.array(r["bords"], float)
        hist, _ = np.histogram(np.clip(df[c], bords[0], bords[-1]), bins=bords)
        psi = _psi(r["proportions"], hist / hist.sum())
        smd = (float(df[c].mean()) - r["moyenne"]) / (r["ecart_type"] or 1)
        variables.append({"variable": c, "psi": round(psi, 3), "ecart_moyenne_sd": round(smd, 2),
                          "moyenne_reference": round(r["moyenne"], 1), "moyenne_observee": round(float(df[c].mean()), 1),
                          "alerte": psi > 0.2 or abs(smd) > 0.5})
    for c in ["ville", "type_bien"]:
        cats = list(ref[c]); obs = df[c].value_counts(normalize=True)
        psi = _psi([ref[c][k] for k in cats], [obs.get(k, 0.0) for k in cats])
        variables.append({"variable": c, "psi": round(psi, 3), "alerte": psi > 0.2})
    alertes = [v["variable"] for v in variables if v["alerte"]]
    return {"statut": "alerte" if alertes else "stable", "observations": len(df),
            "variables_en_alerte": alertes, "variables": variables,
            "regle": "PSI > 0,2 ou |écart de moyenne| > 0,5 écart-type",
            "action": "Une alerte persistante justifie de relancer le flow Prefect de réentraînement."}


def _prechauffer_shap():
    """Initialise SHAP au demarrage du pod (sinon le 1er appel de chaque pod coutait 7 a 10 s)."""
    try:
        expliquer_bien(Bien(ville=VILLES[0], type_bien=TYPES[0], surface=80, chambres=3,
                            score_quartier=5, age=10, etage=1, jardin=0, parking=0, piscine=0))
        journal.info("explicateur SHAP pret")
    except Exception:
        journal.warning("prechauffage SHAP impossible : l'explication sera initialisee au 1er appel")


_prechauffer_shap()


# ---------- copilote : gestion des discussions et « A propos » ----------
class ModifConversation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    titre: Optional[str] = Field(default=None, min_length=1, max_length=80)
    epinglee: Optional[bool] = None
    favori: Optional[bool] = None


@app.patch("/v1/assistant/conversations/{conversation_id}")
def modifier_conversation(conversation_id: int, m: ModifConversation, u=Depends(utilisateur)):
    """Renommer, epingler ou mettre en favori une discussion (uniquement les siennes)."""
    champs = m.model_dump(exclude_none=True)
    if not champs:
        raise HTTPException(422, "aucune modification demandée")
    if "titre" in champs:
        champs["titre"] = champs["titre"].strip()
        if not champs["titre"]:
            raise HTTPException(422, "le titre ne peut pas être vide")
    with db() as con:
        if con.execute("SELECT 1 FROM assistant_conversations WHERE id=? AND user_id=?",
                       (conversation_id, u["id"])).fetchone() is None:
            raise HTTPException(404, "conversation introuvable")
        for col, val in champs.items():            # colonnes fixees par le schema : pas d'injection
            con.execute(f"UPDATE assistant_conversations SET {col}=? WHERE id=? AND user_id=?",
                        (int(val) if isinstance(val, bool) else val, conversation_id, u["id"]))
        r = con.execute("SELECT id,titre,cree_le,modifie_le,epinglee,favori FROM assistant_conversations "
                        "WHERE id=?", (conversation_id,)).fetchone()
    return {**dict(r), "epinglee": bool(r["epinglee"]), "favori": bool(r["favori"])}


@app.get("/v1/assistant/about")
def a_propos_assistant(u=Depends(utilisateur)):
    externe = bool(os.getenv("GROQ_API_KEY"))
    guides = []
    for chemin in sorted(BASE_DOCS.glob("*.md")):
        lignes = chemin.read_text(encoding="utf-8").splitlines()
        version = next((l.strip("* ") for l in lignes if l.startswith("**Version")), "")
        guides.append({"titre": titre_guide(chemin.name), "version": version})
    with db() as con:
        nb_conv = con.execute("SELECT COUNT(*) n FROM assistant_conversations WHERE user_id=?", (u["id"],)).fetchone()["n"]
        nb_msg = con.execute("SELECT COUNT(*) n FROM assistant_messages WHERE user_id=? AND role='user'", (u["id"],)).fetchone()["n"]
    return {
        "nom": "Copilote ImmoAI", "version": VERSION_API,
        "description": "Assistant immobilier de la plateforme ImmoAI Maroc. Il répond à partir d'une base de guides "
                       "vérifiés et affiche ses sources à la fin de chaque réponse.",
        "moteur": f"Modèle de langage ({GROQ_MODEL}) guidé par les documents" if externe
                  else "Recherche dans les guides locaux, sans modèle externe",
        "capacites": ["Analyser un projet d'achat décrit en langage courant avec les calculateurs de l'application "
                      "(budget, frais, surface accessible, alertes, plan d'achat)",
                      "Expliquer les étapes et documents d'un achat immobilier au Maroc",
                      "Aider à préparer un budget et comparer un crédit",
                      "Calculer prudemment un rendement locatif",
                      "Répondre aux échanges courants (salutations, aide)"],
        "limites": ["Ne remplace ni un notaire, ni une banque, ni un agent immobilier",
                    "Ne fournit aucun prix de marché réel ni comparable : les données de la plateforme sont simulées",
                    "Refuse d'inventer une information absente de ses guides"],
        "confidentialite": "Vos discussions sont privées : elles ne sont visibles que par vous et vous pouvez les supprimer à tout moment."
                           + (" Les questions sont transmises au fournisseur du modèle pour générer la réponse." if externe else
                              " Aucune question n'est envoyée à un service externe."),
        "guides": guides,
        "vos_statistiques": {"discussions": nb_conv, "questions_posees": nb_msg},
    }


# ---------- exports (CSV / Excel) et journal d'audit ----------
COLONNES_ESTIMATIONS = [
    ("id", "N°"), ("date", "Date"), ("ville", "Ville"), ("type_bien", "Type de bien"),
    ("surface", "Surface (m²)"), ("chambres", "Chambres"), ("age", "Âge (ans)"),
    ("standing", "Standing du quartier (1-10)"), ("etage", "Étage"), ("jardin", "Jardin"),
    ("parking", "Parking"), ("piscine", "Piscine"), ("prix", "Prix estimé (DH)"),
    ("bas", "Fourchette basse (DH)"), ("haut", "Fourchette haute (DH)"),
    ("prix_m2", "Prix au m² (DH)"), ("version_modele", "Version du modèle"),
]


def _ligne_export(r):
    e = json.loads(r["entrees"])
    oui = lambda v: "oui" if v else "non"
    return {"id": r["id"], "date": r["cree_le"][:19].replace("T", " "), "ville": r["ville"],
            "type_bien": r["type_bien"], "surface": e.get("surface"), "chambres": e.get("chambres"),
            "age": e.get("age"), "standing": e.get("score_quartier"), "etage": e.get("etage"),
            "jardin": oui(e.get("jardin")), "parking": oui(e.get("parking")),
            "piscine": oui(e.get("piscine")), "prix": r["prix"], "bas": r["bas"], "haut": r["haut"],
            "prix_m2": round(r["prix"] / e["surface"]) if e.get("surface") else None,
            "version_modele": r["version_modele"]}


def _fichier(colonnes, lignes, format_, nom, feuille):
    horodatage = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M")
    if format_ == "xlsx":
        corps = vers_xlsx(colonnes, lignes, feuille)
        type_ = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        corps, type_ = vers_csv(colonnes, lignes), "text/csv; charset=utf-8"
    return Response(corps, media_type=type_, headers={
        "Content-Disposition": f'attachment; filename="{nom}-{horodatage}.{format_}"',
        "Cache-Control": "no-store"})


@app.get("/v1/history/export")
def exporter_historique(req: Request, format: Literal["csv", "xlsx"] = "xlsx", u=Depends(utilisateur)):
    """Toutes les estimations de l'utilisateur connecte, et seulement les siennes."""
    with db() as con:
        rows = con.execute("SELECT * FROM estimations WHERE user_id=? ORDER BY id DESC", (u["id"],)).fetchall()
    auditer("export_historique", u["id"], u["id"], f"{len(rows)} estimation(s) · {format}", req)
    noter_rapport(u["id"], format, f"Export {format.upper()} de {len(rows)} estimation(s)",
                  f"/v1/history/export?format={format}")
    return _fichier(COLONNES_ESTIMATIONS, [_ligne_export(r) for r in rows], format,
                    "immoai-mes-estimations", "Mes estimations")


@app.get("/admin/export/{jeu}")
def exporter_admin(jeu: Literal["estimations", "utilisateurs", "audit"], req: Request,
                   format: Literal["csv", "xlsx"] = "xlsx", a=Depends(admin)):
    with db() as con:
        if jeu == "estimations":
            rows = con.execute("SELECT * FROM estimations ORDER BY id DESC").fetchall()
            colonnes = [("user_id", "Utilisateur n°")] + COLONNES_ESTIMATIONS
            lignes = [dict(_ligne_export(r), user_id=r["user_id"]) for r in rows]
        elif jeu == "utilisateurs":
            rows = con.execute(
                "SELECT u.*, COUNT(e.id) nb, MAX(e.cree_le) derniere FROM users u "
                "LEFT JOIN estimations e ON e.user_id=u.id GROUP BY u.id ORDER BY u.id").fetchall()
            colonnes = [("id", "N°"), ("nom", "Nom"), ("email", "E-mail"), ("role", "Rôle"),
                        ("statut", "Statut"), ("cree_le", "Inscrit le"), ("nb", "Estimations"),
                        ("derniere", "Dernière estimation")]
            lignes = [{"id": r["id"], "nom": r["nom"], "email": r["email"], "role": r["role"],
                       "statut": "actif" if r["actif"] else "suspendu",
                       "cree_le": r["cree_le"][:19].replace("T", " "), "nb": r["nb"],
                       "derniere": (r["derniere"] or "")[:19].replace("T", " ")} for r in rows]
        else:
            colonnes = [("date", "Date"), ("action", "Action"), ("acteur", "Auteur"),
                        ("cible", "Compte concerné"), ("details", "Détails"), ("ip", "Adresse IP"),
                        ("resultat", "Résultat")]
            lignes = [{**x, "resultat": "succès" if x["succes"] else "échec"} for x in _lire_audit(con, 5000)]
    auditer("export_admin", a["id"], details=f"{jeu} · {len(lignes)} ligne(s) · {format}", req=req)
    return _fichier(colonnes, lignes, format, f"immoai-{jeu}", jeu.capitalize())


def _lire_audit(con, limite, action=None, echecs=False):
    filtres, params = [], []
    if action:
        filtres.append("a.action=?"); params.append(action)
    if echecs:
        filtres.append("a.succes=0")
    where = ("WHERE " + " AND ".join(filtres)) if filtres else ""
    rows = con.execute(
        "SELECT a.*, ua.nom acteur_nom, ua.email acteur_email, uc.nom cible_nom, uc.email cible_email "
        "FROM audit a LEFT JOIN users ua ON ua.id=a.acteur_id LEFT JOIN users uc ON uc.id=a.cible_id "
        f"{where} ORDER BY a.id DESC LIMIT ?", (*params, limite)).fetchall()
    return [{"id": r["id"], "date": r["cree_le"][:19].replace("T", " "), "code": r["action"],
             "action": ACTIONS_AUDIT.get(r["action"], r["action"]),
             "acteur": f"{r['acteur_nom']} ({r['acteur_email']})" if r["acteur_nom"] else "—",
             "cible": f"{r['cible_nom']} ({r['cible_email']})" if r["cible_nom"] else "",
             "details": r["details"], "ip": r["ip"], "succes": bool(r["succes"])} for r in rows]


@app.get("/admin/audit")
def journal_audit(limite: int = Query(100, ge=1, le=1000), action: Optional[str] = None,
                  echecs: bool = False, a=Depends(admin)):
    if action is not None and action not in ACTIONS_AUDIT:
        raise HTTPException(422, "action inconnue")
    depuis = (datetime.now(timezone.utc) - timedelta(hours=24)).isoformat(timespec="seconds")
    with db() as con:
        evenements = _lire_audit(con, limite, action, echecs)
        compteurs = con.execute("SELECT action, COUNT(*) n FROM audit WHERE cree_le>=? GROUP BY action",
                                (depuis,)).fetchall()
        refus_ip = con.execute(
            "SELECT ip, COUNT(*) n FROM audit WHERE action='connexion_refusee' AND cree_le>=? "
            "GROUP BY ip HAVING n>=5 ORDER BY n DESC", (depuis,)).fetchall()
    c = {r["action"]: r["n"] for r in compteurs}
    return {"evenements": evenements,
            "actions": [{"code": k, "libelle": v} for k, v in ACTIONS_AUDIT.items()],
            "dernieres_24h": {"total": sum(c.values()), "connexions": c.get("connexion", 0),
                              "refus": c.get("connexion_refusee", 0),
                              "actions_admin": sum(c.get(k, 0) for k in (
                                  "role_modifie", "compte_suspendu", "compte_reactive",
                                  "modele_recharge", "export_admin"))},
            "alertes": [{"ip": r["ip"] or "inconnue", "refus": r["n"],
                         "message": f"{r['n']} connexions refusées en 24 h depuis cette adresse"}
                        for r in refus_ip]}


# ---------- assistant personnel d'achat : capacite, simulations, projets, alertes, documents ----------
def noter_rapport(uid, type_, titre, lien=""):
    with db() as con:
        con.execute("INSERT INTO rapports(user_id,type,titre,lien,cree_le) VALUES(?,?,?,?,?)",
                    (uid, type_, titre, lien, maintenant()))


def _enregistrer_simulation(uid, type_, titre, entrees, resultat):
    with db() as con:
        cur = con.execute("INSERT INTO simulations(user_id,type,titre,entrees,resultat,cree_le) VALUES(?,?,?,?,?,?)",
                          (uid, type_, titre, json.dumps(entrees, ensure_ascii=False),
                           json.dumps(resultat, ensure_ascii=False), maintenant()))
        return cur.lastrowid


def _f(n):
    return f"{int(round(n)):,}".replace(",", " ")


class DemandeCapacite(BaseModel):
    model_config = ConfigDict(extra="forbid")
    revenu: float = Field(ge=0, le=10_000_000)
    charges: float = Field(0, ge=0, le=10_000_000)
    apport: float = Field(0, ge=0, le=100_000_000)
    annees: int = Field(20, ge=5, le=30)
    taux: float = Field(4.5, ge=0, le=15)
    prix_vise: Optional[float] = Field(None, ge=50_000, le=100_000_000)
    enregistrer: bool = True


@app.post("/v1/capacite")
def capacite_achat(q: DemandeCapacite, u=Depends(utilisateur)):
    """Diagnostic de capacite d'achat (repere indicatif, pas une offre de credit)."""
    res = calculs.diagnostic_capacite(q.revenu, q.charges, q.apport, q.annees, q.taux, q.prix_vise)
    if q.enregistrer:
        titre = f"Capacité · budget {_f(res['prix_accessible'])} DH sur {q.annees} ans"
        res["simulation_id"] = _enregistrer_simulation(u["id"], "capacite", titre, q.model_dump(), res)
    return res


class DemandeCout(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prix: float = Field(ge=10_000, le=100_000_000)
    emprunt: float = Field(0, ge=0, le=100_000_000)
    taux: dict = {}
    divers: Optional[float] = Field(None, ge=0, le=1_000_000)
    enregistrer: bool = True


@app.post("/v1/calculs/cout-achat")
def cout_achat(q: DemandeCout, u=Depends(utilisateur)):
    taux = {k: float(v) for k, v in q.taux.items() if k in calculs.TAUX_FRAIS and 0 <= float(v) <= 10}
    frais = calculs.frais_achat(q.prix, min(q.emprunt, q.prix * 1.2), taux, q.divers)
    res = {"prix": int(q.prix), "frais": frais, "cout_total": int(round(q.prix + frais["total"])),
           "liquidites": int(round(max(0, q.prix + frais["total"] - q.emprunt)))}
    if q.enregistrer:
        res["simulation_id"] = _enregistrer_simulation(
            u["id"], "cout", f"Coût d'achat · {_f(q.prix)} DH + {_f(frais['total'])} DH de frais", q.model_dump(), res)
    return res


class DemandeCredit(BaseModel):
    model_config = ConfigDict(extra="forbid")
    prix: float = Field(ge=10_000, le=100_000_000)
    apport: float = Field(0, ge=0, le=100_000_000)
    taux: float = Field(4.5, ge=0, le=15)
    annees: int = Field(20, ge=1, le=40)
    revenu: Optional[float] = Field(None, ge=0)
    charges: float = Field(0, ge=0)
    enregistrer: bool = True


@app.post("/v1/calculs/credit")
def simulation_credit(q: DemandeCredit, u=Depends(utilisateur)):
    capital = max(0.0, q.prix - q.apport)
    m = calculs.mensualite(capital, q.taux, q.annees)
    res = {"capital": int(round(capital)), "mensualite": int(round(m)),
           "total_rembourse": int(round(m * q.annees * 12)),
           "interets": int(round(max(0, m * q.annees * 12 - capital))),
           "endettement_pct": round(100 * (m + q.charges) / q.revenu, 1) if q.revenu else None}
    if q.enregistrer:
        res["simulation_id"] = _enregistrer_simulation(
            u["id"], "credit", f"Crédit · {_f(capital)} DH sur {q.annees} ans → {_f(m)} DH/mois", q.model_dump(), res)
    return res


@app.get("/v1/simulations")
def lister_simulations(type: Optional[Literal["capacite", "cout", "credit"]] = None, u=Depends(utilisateur)):
    with db() as con:
        rows = con.execute("SELECT * FROM simulations WHERE user_id=? AND (? IS NULL OR type=?) ORDER BY id DESC LIMIT 100",
                           (u["id"], type, type)).fetchall()
    return [{"id": r["id"], "type": r["type"], "titre": r["titre"], "date": r["cree_le"],
             "entrees": json.loads(r["entrees"]), "resultat": json.loads(r["resultat"])} for r in rows]


@app.delete("/v1/simulations/{sid}", status_code=204)
def supprimer_simulation(sid: int, u=Depends(utilisateur)):
    with db() as con:
        if con.execute("DELETE FROM simulations WHERE id=? AND user_id=?", (sid, u["id"])).rowcount == 0:
            raise HTTPException(404, "simulation introuvable")


# --- projets immobiliers et planificateur ---
CLES_PROJET = {"ville", "type_bien", "budget", "apport", "revenu", "charges", "surface", "chambres", "enfants",
               "famille", "usage", "annees", "taux", "standing", "age", "parking"}


class Projet(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nom: str = Field(min_length=2, max_length=80)
    criteres: dict
    date_cible: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")


class ModifProjet(BaseModel):
    model_config = ConfigDict(extra="forbid")
    nom: Optional[str] = Field(None, min_length=2, max_length=80)
    criteres: Optional[dict] = None
    date_cible: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    etapes_faites: Optional[list[str]] = None


def _criteres_propres(c):
    propres = {k: v for k, v in c.items() if k in CLES_PROJET and v not in (None, "")}
    if "ville" in propres and propres["ville"] not in VILLES:
        raise HTTPException(422, "ville inconnue")
    if "type_bien" in propres and propres["type_bien"] not in TYPES:
        raise HTTPException(422, "type de bien inconnu")
    for k in ("budget", "apport", "revenu", "charges", "surface", "chambres", "enfants", "annees", "taux", "standing", "age"):
        if k in propres:
            try:
                propres[k] = float(propres[k]) if k in ("taux",) else int(float(propres[k]))
            except (TypeError, ValueError):
                raise HTTPException(422, f"{k} doit être un nombre")
            if propres[k] < 0:
                raise HTTPException(422, f"{k} doit être positif")
    return propres


def _projet_detail(r):
    from datetime import date as _date
    criteres = json.loads(r["criteres"])
    analyse = assistant_achat.analyser(criteres, predire_biens, domaine)
    faites = json.loads(r["etapes_faites"])
    prix_ref = analyse["budget"]["prix_max"]
    if analyse["ville"] and prix_ref:
        prix_ref = min(prix_ref, analyse["ville"]["prix_bien_cible"])
    planning = None
    if prix_ref:
        apport = criteres.get("apport", criteres.get("budget", 0))
        cible = _date.fromisoformat(r["date_cible"]) if r["date_cible"] else None
        debut = _date.fromisoformat(r["cree_le"][:10])
        planning = planificateur.planifier(prix_ref, apport, avec_credit=analyse["mode"] == "credit",
                                           debut=debut, date_acte=cible, faites=faites)
    return {"id": r["id"], "nom": r["nom"], "criteres": criteres, "date_cible": r["date_cible"],
            "cree_le": r["cree_le"], "modifie_le": r["modifie_le"], "etapes_faites": faites,
            "analyse": analyse, "planning": planning}


@app.get("/v1/projets")
def lister_projets(u=Depends(utilisateur)):
    with db() as con:
        rows = con.execute("SELECT * FROM projets WHERE user_id=? ORDER BY modifie_le DESC", (u["id"],)).fetchall()
    out = []
    for r in rows:
        c = json.loads(r["criteres"])
        out.append({"id": r["id"], "nom": r["nom"], "criteres": c, "date_cible": r["date_cible"],
                    "modifie_le": r["modifie_le"], "nb_etapes_faites": len(json.loads(r["etapes_faites"]))})
    return out


@app.post("/v1/projets", status_code=201)
def creer_projet(p: Projet, u=Depends(utilisateur)):
    criteres = _criteres_propres(p.criteres)
    if not (criteres.get("budget") or criteres.get("revenu")):
        raise HTTPException(422, "indiquez au moins un budget ou un revenu")
    with db() as con:
        if con.execute("SELECT COUNT(*) n FROM projets WHERE user_id=?", (u["id"],)).fetchone()["n"] >= 20:
            raise HTTPException(409, "20 projets au maximum")
        cur = con.execute("INSERT INTO projets(user_id,nom,criteres,date_cible,cree_le,modifie_le) VALUES(?,?,?,?,?,?)",
                          (u["id"], p.nom, json.dumps(criteres, ensure_ascii=False), p.date_cible,
                           maintenant(), maintenant()))
        r = con.execute("SELECT * FROM projets WHERE id=?", (cur.lastrowid,)).fetchone()
    return _projet_detail(r)


def _projet(pid, uid):
    with db() as con:
        r = con.execute("SELECT * FROM projets WHERE id=? AND user_id=?", (pid, uid)).fetchone()
    if r is None:
        raise HTTPException(404, "projet introuvable")
    return r


@app.get("/v1/projets/{pid}")
def lire_projet(pid: int, u=Depends(utilisateur)):
    return _projet_detail(_projet(pid, u["id"]))


@app.patch("/v1/projets/{pid}")
def modifier_projet(pid: int, m: ModifProjet, u=Depends(utilisateur)):
    _projet(pid, u["id"])
    champs = {}
    if m.nom is not None:
        champs["nom"] = m.nom
    if m.criteres is not None:
        champs["criteres"] = json.dumps(_criteres_propres(m.criteres), ensure_ascii=False)
    if m.date_cible is not None:
        champs["date_cible"] = m.date_cible
    if m.etapes_faites is not None:
        valides = {e[0] for e in planificateur.ETAPES}
        champs["etapes_faites"] = json.dumps([e for e in dict.fromkeys(m.etapes_faites) if e in valides])
    if not champs:
        raise HTTPException(422, "aucune modification fournie")
    champs["modifie_le"] = maintenant()
    with db() as con:
        con.execute(f"UPDATE projets SET {', '.join(k + '=?' for k in champs)} WHERE id=? AND user_id=?",
                    (*champs.values(), pid, u["id"]))
    return _projet_detail(_projet(pid, u["id"]))


@app.delete("/v1/projets/{pid}", status_code=204)
def supprimer_projet(pid: int, u=Depends(utilisateur)):
    with db() as con:
        if con.execute("DELETE FROM projets WHERE id=? AND user_id=?", (pid, u["id"])).rowcount == 0:
            raise HTTPException(404, "projet introuvable")


# --- alertes intelligentes ---
@app.get("/v1/alertes")
def alertes_intelligentes(u=Depends(utilisateur)):
    alertes = []

    def ajoute(cle, niveau, titre, message, lien):
        alertes.append({"id": cle, "niveau": niveau, "titre": titre, "message": message, "lien": lien})

    with db() as con:
        projets = con.execute("SELECT * FROM projets WHERE user_id=? ORDER BY modifie_le DESC LIMIT 5", (u["id"],)).fetchall()
        capa = con.execute("SELECT * FROM simulations WHERE user_id=? AND type='capacite' ORDER BY id DESC LIMIT 1",
                           (u["id"],)).fetchone()
        estims = con.execute("SELECT * FROM estimations WHERE user_id=? ORDER BY id DESC LIMIT 20", (u["id"],)).fetchall()
        favoris = con.execute("SELECT e.* FROM estimations e JOIN favoris f ON f.estimation_id=e.id "
                              "WHERE f.user_id=? AND e.user_id=?", (u["id"], u["id"])).fetchall()
    budget_ref = None
    for r in projets:
        d = _projet_detail(r)
        a, nom = d["analyse"], d["nom"]
        if budget_ref is None and a["budget"]["prix_max"]:
            budget_ref = (a["budget"]["prix_max"], nom)
        if a["ville"] and a["ville"]["ecart"] is not None and a["ville"]["ecart"] < 0:
            ajoute(f"projet-{r['id']}-budget", "danger", "Budget dépassé",
                   f"« {nom} » : le bien visé est estimé {_f(-a['ville']['ecart'])} DH au-dessus de votre prix maximal.",
                   f"/projets?id={r['id']}")
        for al in (d["planning"] or {}).get("alertes", []):
            ajoute(f"projet-{r['id']}-{al['titre']}", al["niveau"], al["titre"], f"« {nom} » : {al['message']}",
                   f"/projets?id={r['id']}")
    if capa:
        res = json.loads(capa["resultat"])
        sc = res.get("scenario")
        if sc and sc["endettement_pct"] > calculs.SEUIL_ENDETTEMENT:
            ajoute(f"capa-{capa['id']}", "danger", "Taux d'endettement élevé",
                   f"Votre dernier diagnostic donne {str(sc['endettement_pct']).replace('.', ',')} % d'endettement, "
                   "au-delà du repère de 40 %.", "/capacite")
        elif sc and sc["endettement_pct"] > calculs.SEUIL_VIGILANCE:
            ajoute(f"capa-{capa['id']}", "attention", "Endettement à surveiller",
                   f"Votre dernier diagnostic donne {str(sc['endettement_pct']).replace('.', ',')} % d'endettement.",
                   "/capacite")
        if budget_ref is None:
            budget_ref = (res["prix_accessible"], "votre diagnostic")
    dom = domaine()
    for e in estims:
        pb = verifier_coherence(json.loads(e["entrees"]), dom)
        graves = [x for x in pb if x["niveau"] in ("danger", "attention")]
        if graves:
            ajoute(f"estim-{e['id']}", "attention", "Caractéristiques incohérentes",
                   f"Estimation n° {e['id']} ({e['type_bien']} à {e['ville']}) : {graves[0]['message']}", "/suivi")
    if budget_ref:
        for e in favoris:
            if e["prix"] > budget_ref[0] * 1.02:
                ajoute(f"fav-{e['id']}", "attention", "Favori hors budget",
                       f"{e['type_bien'].capitalize()} à {e['ville']} ({_f(e['prix'])} DH) dépasse le prix maximal "
                       f"de {budget_ref[1]} ({_f(budget_ref[0])} DH).", "/suivi")
    ordre = {"danger": 0, "attention": 1, "info": 2}
    alertes.sort(key=lambda a: ordre.get(a["niveau"], 3))
    return {"alertes": alertes[:30], "total": len(alertes)}


# --- mon espace ---
@app.get("/v1/espace")
def mon_espace(u=Depends(utilisateur)):
    with db() as con:
        q = lambda sql: con.execute(sql, (u["id"],)).fetchall()
        estims = q("SELECT * FROM estimations WHERE user_id=? ORDER BY id DESC LIMIT 5")
        projets = q("SELECT * FROM projets WHERE user_id=? ORDER BY modifie_le DESC LIMIT 5")
        favoris = q("SELECT e.* FROM estimations e JOIN favoris f ON f.estimation_id=e.id WHERE f.user_id=? ORDER BY f.id DESC LIMIT 5")
        sims = q("SELECT * FROM simulations WHERE user_id=? ORDER BY id DESC LIMIT 6")
        comps = q("SELECT * FROM comparaisons WHERE user_id=? ORDER BY cree_le DESC LIMIT 5")
        rapps = q("SELECT * FROM rapports WHERE user_id=? ORDER BY id DESC LIMIT 6")
        docs_ = q("SELECT id,nom,type_doc,cree_le FROM documents_analyses WHERE user_id=? ORDER BY id DESC LIMIT 5")
        compte = {t: con.execute(f"SELECT COUNT(*) n FROM {t} WHERE user_id=?", (u["id"],)).fetchone()["n"]
                  for t in ("estimations", "projets", "favoris", "simulations", "comparaisons", "rapports",
                            "documents_analyses")}
    budget = None
    capa = next((s for s in sims if s["type"] == "capacite"), None)
    if capa:
        r = json.loads(capa["resultat"])
        budget = {"source": "diagnostic de capacité", "prix_accessible": r["prix_accessible"],
                  "budget_total": r["budget_total"], "mensualite_max": r["mensualite_max"], "date": capa["cree_le"]}
    elif projets:
        c = json.loads(projets[0]["criteres"])
        if c.get("budget"):
            budget = {"source": f"projet « {projets[0]['nom']} »", "budget_total": c["budget"],
                      "prix_accessible": int(round(calculs.prix_max_comptant(c["budget"]), -3)), "date": projets[0]["modifie_le"]}
    return {"compteurs": compte, "budget": budget,
            "estimations": [ligne(r) for r in estims], "favoris": [ligne(r) for r in favoris],
            "projets": [{"id": r["id"], "nom": r["nom"], "criteres": json.loads(r["criteres"]), "modifie_le": r["modifie_le"]}
                        for r in projets],
            "simulations": [{"id": r["id"], "type": r["type"], "titre": r["titre"], "date": r["cree_le"]} for r in sims],
            "comparaisons": [{"id": r["id"], "ids": r["ids"], "titre": r["titre"], "date": r["cree_le"]} for r in comps],
            "rapports": [{"id": r["id"], "type": r["type"], "titre": r["titre"], "lien": r["lien"], "date": r["cree_le"]}
                         for r in rapps],
            "documents": [dict(r) for r in docs_]}


# --- analyse de documents (OCR) ---
@app.get("/v1/documents/statut")
def statut_documents(u=Depends(utilisateur)):
    return {"ocr_images": docs_immo.ocr_disponible(), "formats": ["PDF", "JPG", "PNG"], "taille_max_mo": 10}


@app.post("/v1/documents", status_code=201)
async def analyser_document(fichier: UploadFile = File(...), u=Depends(utilisateur)):
    limiter("doc:%s" % u["id"], 10)
    donnees = await fichier.read(docs_immo.TAILLE_MAX + 1)
    nom = (fichier.filename or "document")[-120:]
    try:
        texte, methode, pages = docs_immo.extraire_texte(nom, donnees)
    except ValueError as e:
        raise HTTPException(422, str(e))
    if len(texte.strip()) < 30:
        raise HTTPException(422, "aucun texte lisible n'a été trouvé dans ce document")
    analyse = docs_immo.analyser_texte(texte)
    analyse.update({"methode": methode, "pages": pages, "nom": nom})
    with db() as con:
        cur = con.execute("INSERT INTO documents_analyses(user_id,nom,type_doc,methode,analyse,cree_le) VALUES(?,?,?,?,?,?)",
                          (u["id"], nom, analyse["type"], methode, json.dumps(analyse, ensure_ascii=False), maintenant()))
    journal.info("document analyse user_id=%s type=%s", u["id"], analyse["type"])
    return {"id": cur.lastrowid, **analyse}


@app.get("/v1/documents")
def lister_documents(u=Depends(utilisateur)):
    with db() as con:
        rows = con.execute("SELECT * FROM documents_analyses WHERE user_id=? ORDER BY id DESC LIMIT 50", (u["id"],)).fetchall()
    return [{"id": r["id"], "cree_le": r["cree_le"], **json.loads(r["analyse"])} for r in rows]


@app.delete("/v1/documents/{did}", status_code=204)
def supprimer_document(did: int, u=Depends(utilisateur)):
    with db() as con:
        if con.execute("DELETE FROM documents_analyses WHERE id=? AND user_id=?", (did, u["id"])).rowcount == 0:
            raise HTTPException(404, "document introuvable")
