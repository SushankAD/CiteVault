# CiteVault — Hybrid-Search Document Q&A Engine

Searching dense 100-page PDFs with `Ctrl+F` misses paraphrased concepts, while pasting text into generic chatbots risks hallucinations with no verifiable source. **CiteVault** ingests PDFs into PostgreSQL (`pgvector` + full-text `tsvector`), merges semantic and keyword search via Reciprocal Rank Fusion (RRF), and serves grounded LLM answers with clickable `[1]`, `[2]` citations linked directly to the exact page and paragraph.

## Architecture

```mermaid
flowchart LR
    U["PDF Upload"] --> P["pypdf Paragraph Chunker\n(page_number, paragraph_index)"]
    P --> E["all-MiniLM-L6-v2\n(384-d vectors)"]
    P --> T["PostgreSQL to_tsvector\n('english')"]
    E --> DB[("PostgreSQL 16 + pgvector\nHNSW + GIN Indexes")]
    T --> DB

    Q["User Question"] --> VS["Vector Search\n(cosine distance)"]
    Q --> KS["Keyword Search\n(ts_rank + @@)"]
    DB --> VS
    DB --> KS
    VS --> RRF["Reciprocal Rank Fusion\n1/(60+r_v) + 1/(60+r_k)"]
    KS --> RRF
    RRF --> LLM["Grounded LLM Prompt\n[1], [2], ..."]
    LLM --> UI["React 3-Panel UI\nClickable Citation Verification"]
```

## Retrieval Eval & Test Metrics

| Suite | Scope | Observed Result |
| --- | --- | --- |
| Retrieval Evals (`pytest -m eval`) | 16 queries across 3 multi-page PDFs (12 pages) | **Recall@5: `1.000`** · **MRR: `1.000`** |
| Unit & API Tests (`pytest -m "not eval"`) | RRF math, PDF chunking, FastAPI `TestClient` | **10 passed** |
| Linting & Frontend Build | `ruff check .`, `oxlint`, `tsc -b && vite build` | **0 errors, 0 warnings** |

## Tech Stack

- **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, `pypdf`, `sentence-transformers` (`all-MiniLM-L6-v2`), `openai` SDK, `pytest`, `ruff`
- **Database:** PostgreSQL 16 + `pgvector` (`HNSW` vector index + `GIN` full-text index)
- **Frontend:** React, TypeScript, Vite, Tailwind CSS
- **CI/CD & Containers:** Docker, Docker Compose, GitHub Actions

## Local Setup

### 1. Start PostgreSQL 16 (`pgvector`)
```bash
docker compose up -d
```

### 2. Run the FastAPI Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Optional: set LLM_API_KEY (or LLM_BASE_URL for local Ollama) in backend/.env for POST /api/ask

alembic upgrade head
python -m scripts.seed_samples   # Optional: pre-load 2 sample PDFs
uvicorn app.main:app --reload
```
API docs are available at `http://localhost:8000/docs`.

### 3. Run the React Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### 4. Run Tests & Evals
```bash
cd backend
ruff check .
pytest -v -m "not eval"   # Fast unit + API integration tests (no DB required)
pytest -v -s tests/test_evals.py   # Retrieval eval suite (requires Postgres)
```

### 5. Run Backend via Docker
```bash
docker build -t citevault-backend ./backend
docker run --rm -p 8000:8000 \
  --network citevault_default \
  -e DATABASE_URL=postgresql+psycopg://citevault:citevault_dev_password@citevault-db:5432/citevault \
  -e LLM_API_KEY=your-key-here \
  citevault-backend
```

## Production Deployment (Render / Railway + Vercel)

1. **Database:** Provision PostgreSQL 16 with the `pgvector` extension enabled.
2. **Backend (Render/Railway):** Deploy `./backend` using `backend/Dockerfile` with environment variables:
   - `DATABASE_URL`
   - `LLM_API_KEY` (and optional `LLM_MODEL`, `LLM_BASE_URL`)
   - `CORS_ORIGINS=["https://your-vercel-domain.vercel.app"]`
   - Pre-load sample PDFs once via `python -m scripts.seed_samples`.
3. **Frontend (Vercel):** Deploy `./frontend` with `VITE_API_URL=https://your-backend-domain.onrender.com`.
