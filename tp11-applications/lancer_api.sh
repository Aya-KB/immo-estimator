#!/usr/bin/env bash
# Lance l'API FastAPI existante (api/main.py) pour le TP11, sur le port 8200.
# Base SQLite isolee dans tp11-applications/tmp/ (jamais data/app.db).
# Les secrets locaux sont generes une fois dans tmp/api.env (non commite).
set -e
ICI="$(cd "$(dirname "$0")" && pwd)"; RACINE="$(dirname "$ICI")"
mkdir -p "$ICI/tmp"
if [ ! -f "$ICI/tmp/api.env" ]; then
  PY="$RACINE/.venv/Scripts/python.exe"; [ -x "$PY" ] || PY=python
  {
    echo "JWT_SECRET=$("$PY" -c 'import secrets;print(secrets.token_hex(32))')"
    echo "ADMIN_EMAIL=admin.tp11@example.com"
    echo "ADMIN_PASSWORD=$("$PY" -c 'import secrets;print(secrets.token_urlsafe(16))')"
  } > "$ICI/tmp/api.env"
fi
set -a; . "$ICI/tmp/api.env"; set +a
export DB_PATH=tp11-applications/tmp/app.db
export ORIGINES_AUTORISEES=http://localhost:8081
# Sous forte charge CPU, les threads OpenMP de HistGradientBoosting se gênent :
# 1 thread = ~0,1 s par prédiction au lieu de 5-14 s (mesuré, voir bilan-tp11.md).
export OMP_NUM_THREADS=1
cd "$RACINE"
PY="$RACINE/.venv/Scripts/python.exe"; [ -x "$PY" ] || PY="$RACINE/.venv/bin/python"
exec "$PY" -m uvicorn api.main:app --host 0.0.0.0 --port 8200
