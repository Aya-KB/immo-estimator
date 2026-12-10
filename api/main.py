"""API ImmoEstimator : authentification JWT, roles, estimation, historique."""
import hashlib
import json
import logging
import os
import secrets
import socket
import sqlite3
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import joblib
import jwt
import numpy as np
import pandas as pd
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field

from src.commun import TYPES, VILLES, construire

# ---------- configuration : tout vient de l'environnement (jamais en dur) ----------
JWT_SECRET = os.environ["JWT_SECRET"]
if len(JWT_SECRET) < 32:
    raise RuntimeError("JWT_SECRET trop court (32 caracteres minimum)")
DB_PATH = os.getenv("DB_PATH", "data/app.db")
DUREE_JETON_MIN = int(os.getenv("DUREE_JETON_MIN", "60"))
LIMITE_ESTIMATIONS = int(os.getenv("LIMITE_PAR_MINUTE", "30"))
LIMITE_LOGIN = int(os.getenv("LIMITE_LOGIN_PAR_MINUTE", "10"))
ORIGINES = os.getenv("ORIGINES_AUTORISEES", "http://localhost:5173").split(",")

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
journal = logging.getLogger("immo-api")   # jamais d'e-mail, de mot de passe ni de jeton

VERSION_API = "1.1"
HOTE = socket.gethostname()
app = FastAPI(title="ImmoEstimator API", version=VERSION_API)
app.add_middleware(CORSMiddleware, allow_origins=ORIGINES, allow_credentials=False,
                   allow_methods=["GET", "POST", "PATCH", "DELETE"],
                   allow_headers=["Authorization", "Content-Type"])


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
        """)
        email, mdp = os.getenv("ADMIN_EMAIL"), os.getenv("ADMIN_PASSWORD")
        if email and mdp and con.execute("SELECT 1 FROM users WHERE email=?",
                                         (email.lower(),)).fetchone() is None:
            con.execute("INSERT OR IGNORE INTO users(email,nom,mdp_hash,role,actif,cree_le) "
                        "VALUES(?,?,?,?,1,?)",
                        (email.lower(), "Administrateur", hacher(mdp), "admin", maintenant()))
            journal.info("compte administrateur cree")


# ---------- modele de production (exporte depuis le registre MLflow) ----------
MODELE = {}


def charger_modele():
    MODELE["m"] = joblib.load("models/prod/model.pkl")
    MODELE["meta"] = json.load(open("models/prod/meta.json"))
    MODELE["version"] = "immo-prix v%s (%s)" % (MODELE["meta"]["version_registre"],
                                                MODELE["meta"]["algorithme"])


init_db()
charger_modele()


# ---------- limite de debit (en memoire, par processus) ----------
appels = defaultdict(deque)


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


class Modif(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actif: Optional[bool] = None
    role: Optional[Literal["user", "admin"]] = None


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
    return {"id": uid, "message": "compte cree"}


@app.post("/auth/login")
def connexion(c: Connexion, req: Request):
    limiter(ip(req), LIMITE_LOGIN)
    with db() as con:
        u = con.execute("SELECT * FROM users WHERE email=?", (c.email.lower(),)).fetchone()
    ok = verifier(c.mot_de_passe, u["mdp_hash"] if u else FAUX_HASH)
    if u is None or not ok or not u["actif"]:
        raise HTTPException(401, "identifiants invalides")   # meme message dans tous les cas
    journal.info("connexion user_id=%s", u["id"])
    return {"access_token": creer_jeton(u), "token_type": "bearer", "role": u["role"],
            "nom": u["nom"], "expire_dans_s": DUREE_JETON_MIN * 60}


@app.get("/auth/me")
def moi(u=Depends(utilisateur)):
    return public(u)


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
                      version_modele=MODELE["version"])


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


# ---------- administration ----------
@app.get("/admin/users")
def lister_users(a=Depends(admin)):
    with db() as con:
        rows = con.execute("SELECT * FROM users ORDER BY id").fetchall()
    return [public(r) for r in rows]


@app.patch("/admin/users/{uid}")
def modifier_user(uid: int, m: Modif, a=Depends(admin)):
    if uid == a["id"] and (m.actif is False or m.role == "user"):
        raise HTTPException(400, "vous ne pouvez pas retirer vos propres droits")
    with db() as con:
        if con.execute("SELECT 1 FROM users WHERE id=?", (uid,)).fetchone() is None:
            raise HTTPException(404, "utilisateur introuvable")
        if m.actif is not None:
            con.execute("UPDATE users SET actif=? WHERE id=?", (int(m.actif), uid))
        if m.role is not None:
            con.execute("UPDATE users SET role=? WHERE id=?", (m.role, uid))
        u = con.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone()
    journal.info("admin user_id=%s a modifie user_id=%s", a["id"], uid)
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


@app.post("/admin/model/reload")
def recharger(a=Depends(admin)):
    charger_modele()
    journal.info("modele recharge par user_id=%s : %s", a["id"], MODELE["version"])
    return {"version_modele": MODELE["version"]}
