# CiteVault — Hybrid-Search Document Q&A Engine

**CiteVault** is a full-stack RAG & hybrid document search engine for dense PDFs. Instead of relying on brittle `Ctrl+F` keyword matching or unverified chatbot answers, it parses PDFs into page- and paragraph-indexed chunks in PostgreSQL (`pgvector` + `tsvector`), fuses semantic and exact keyword rankings with Reciprocal Rank Fusion (RRF), and returns grounded LLM answers with clickable `[1]`, `[2]` citations linked directly to the exact source paragraph.

---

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

---

## Project Structure

```text
CiteVault/
├── docker-compose.yml                 # One-command full-stack setup (db + backend + frontend)
├── README.md
├── .github/
│   └── workflows/
│       └── ci.yml                     # GitHub Actions CI (ruff, pytest, oxlint, vite build)
├── backend/
│   ├── Dockerfile                     # Production FastAPI image (CPU PyTorch + cached model)
│   ├── .dockerignore
│   ├── .env.example
│   ├── pyproject.toml                 # pytest markers & ruff configuration
│   ├── requirements.txt
│   ├── alembic.ini
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/                  # Versioned DB migrations (pgvector, schema, GIN + HNSW)
│   ├── app/
│   │   ├── main.py                    # FastAPI app, CORSMiddleware, /health, router registration
│   │   ├── config.py                  # Pydantic Settings (DATABASE_URL, LLM_*, CORS_ORIGINS)
│   │   ├── api/
│   │   │   ├── documents.py           # POST /api/documents/upload, GET /api/documents
│   │   │   ├── search.py              # POST /api/search
│   │   │   ├── qa.py                  # POST /api/ask
│   │   │   └── evals.py               # GET /api/evals/latest
│   │   ├── db/
│   │   │   ├── session.py             # SQLAlchemy 2.0 engine, SessionLocal, get_db()
│   │   │   └── models.py              # Document, Chunk (Vector(384), TSVECTOR), EvalRun
│   │   ├── schemas/                   # Pydantic v2 request/response contracts
│   │   │   ├── document.py
│   │   │   ├── search.py
│   │   │   ├── qa.py
│   │   │   └── eval.py
│   │   └── services/
│   │       ├── pdf_parser.py          # Page-by-page extraction & bounded paragraph chunker
│   │       ├── embeddings.py          # Cached SentenceTransformer (all-MiniLM-L6-v2)
│   │       ├── search.py              # vector_search, keyword_search, hybrid_search_rrf
│   │       └── qa.py                  # Grounded prompt builder & OpenAI-compatible client
│   ├── scripts/
│   │   └── seed_samples.py            # Idempotent sample PDF loader
│   └── tests/
│       ├── fixtures/                  # Multi-page PDFs for deterministic tests & evals
│       ├── eval_dataset.json          # 16 benchmark Q&A ground-truth cases
│       ├── test_rrf.py                # Unit tests for RRF ranking math
│       ├── test_pdf_parser.py         # Unit tests for whitespace & chunk splitting
│       ├── test_api.py                # FastAPI TestClient integration tests
│       └── test_evals.py              # Recall@5 & MRR evaluation suite (saves to eval_runs)
└── frontend/
    ├── Dockerfile                     # Multi-stage Vite build -> Nginx static server
    ├── .dockerignore
    ├── .env.example
    ├── index.html
    ├── package.json
    ├── vite.config.ts                 # Vite + @tailwindcss/vite
    └── src/
        ├── App.tsx                    # 3-panel layout state & error banner
        ├── index.css
        ├── api/
        │   └── client.ts              # Typed fetch client matching backend Pydantic models
        ├── types/
        │   └── api.ts                 # TypeScript interfaces for documents, search, Q&A, evals
        └── components/
            ├── DocumentSidebar.tsx    # Left panel: PDF list + upload with loading state
            ├── ChatPanel.tsx          # Center panel: Q&A chat + clickable [1], [2] badges
            └── SourceViewer.tsx       # Right panel: highlighted source + Recall@5/MRR card
```

---

## Retrieval Eval & Test Metrics

| Suite | Scope | Observed Result |
| --- | --- | --- |
| Retrieval Evals (`pytest -m eval`) | 16 queries across 3 multi-page PDFs (12 pages) | **Recall@5: `1.000`** · **MRR: `1.000`** |
| Unit & API Tests (`pytest -m "not eval"`) | RRF math, PDF chunking, FastAPI `TestClient` | **10 passed** |
| Linting & Frontend Build | `ruff check .`, `oxlint`, `tsc -b && vite build` | **0 errors, 0 warnings** |

---

## Quick Start (One Command with Docker)

Anyone can run the full stack (PostgreSQL + `pgvector`, database migrations, 2 pre-loaded sample PDFs, FastAPI backend, and React UI) with a single command:

```bash
git clone https://github.com/SushankAD/CiteVault.git
cd CiteVault
LLM_API_KEY=your-openai-compatible-key docker compose up --build
```

- **Frontend UI:** `http://localhost:5173`
- **Backend Swagger Docs:** `http://localhost:8000/docs`

*(If you omit `LLM_API_KEY`, the database, PDF uploads, document sidebar, `/api/search`, and eval metrics still work immediately; `POST /api/ask` also works with local Ollama by setting `LLM_BASE_URL=http://host.docker.internal:11434/v1`.)*

---

## Local Development Setup (Without Full Docker)

### 1. Start PostgreSQL 16 (`pgvector`)
```bash
docker compose up -d db
```

### 2. Run the FastAPI Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Optional: set LLM_API_KEY (or LLM_BASE_URL) in backend/.env for POST /api/ask

alembic upgrade head
python -m scripts.seed_samples   # Optional: pre-load 2 sample PDFs
uvicorn app.main:app --reload
```

### 3. Run the React Frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. Run Tests & Linters
```bash
cd backend
ruff check .
pytest -v -m "not eval"            # Fast unit + API integration tests (no DB required)
pytest -v -s tests/test_evals.py   # Retrieval eval suite (requires Postgres)
```

---

## Production Deployment (Render / Railway + Vercel)

1. **Database:** Provision PostgreSQL 16 with the `pgvector` extension enabled.
2. **Backend (Render/Railway):** Deploy `./backend` using `backend/Dockerfile` with environment variables:
   - `DATABASE_URL`
   - `LLM_API_KEY` (and optional `LLM_MODEL`, `LLM_BASE_URL`)
   - `CORS_ORIGINS=["https://your-vercel-domain.vercel.app"]`
   - Pre-load sample PDFs once via `python -m scripts.seed_samples`.
3. **Frontend (Vercel):** Deploy `./frontend` with `VITE_API_URL=https://your-backend-domain.onrender.com`.
