FROM python:3.11-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 OMP_NUM_THREADS=1
WORKDIR /app
# les bibliotheques d'abord : elles changent rarement
# Tesseract (OCR des documents importes), francais et arabe
RUN apt-get update && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-fra tesseract-ocr-ara \
    && rm -rf /var/lib/apt/lists/*
COPY requirements-api.txt .
RUN pip install --no-cache-dir -r requirements-api.txt
# utilisateur ordinaire et dossier de la base
RUN useradd --create-home app && mkdir /data && chown app /data
# puis le code et le modele de production
COPY api/ ./api/
COPY src/commun.py ./src/commun.py
COPY docs/assistant/ ./docs/assistant/
COPY api/shap_background.csv ./api/shap_background.csv
COPY reports/prefect/metrics.json ./reports/prefect/metrics.json
COPY models/prod/ ./models/prod/
USER app
ENV DB_PATH=/data/app.db
EXPOSE 8000
CMD ["python", "-m", "uvicorn", "api.main:app", "--host", "0.0.0.0", "--port", "8000"]
