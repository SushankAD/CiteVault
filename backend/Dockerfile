FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --upgrade pip \
    && pip install -r requirements.txt

# Pre-cache embedding weights at build time for fast container startup
COPY scripts/download_model.py scripts/download_model.py
RUN python scripts/download_model.py

COPY . .

EXPOSE 8000

CMD ["sh", "-c", "alembic upgrade head && python -m scripts.seed_samples && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
