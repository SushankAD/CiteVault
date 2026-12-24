# CiteVault

**Live Demo:** https://frontend-production-dfd86461.up.railway.app · **API Docs:** https://backend-production-b5864cd1.up.railway.app/docs

[![CI](https://github.com/SushankAD/CiteVault/actions/workflows/ci.yml/badge.svg)](https://github.com/SushankAD/CiteVault/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-336791?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)

**CiteVault** is a full-stack hybrid-search document Q&A engine for dense PDFs. It extracts PDFs into page- and paragraph-indexed chunks inside PostgreSQL (`pgvector` + `tsvector`), fuses semantic and keyword rankings using Reciprocal Rank Fusion (RRF), and returns grounded LLM answers with clickable `[1]`, `[2]` citations tied directly to the exact source paragraph.

---

## Key Features

- **Page- & Paragraph-Indexed PDF Ingestion:** Parses uploaded PDFs via `pypdf` with bounded chunking (`<= 1200` chars) and `ON DELETE CASCADE` storage in PostgreSQL.
- **Hybrid Search with Reciprocal Rank Fusion (RRF):** Combines `pgvector` cosine similarity (`HNSW` index) and PostgreSQL full-text search (`GIN` index + `ts_rank`) using `1/(60 + rank_vector) + 1/(60 + rank_keyword)`.
- **Grounded Cited Q&A:** Prompts an OpenAI-compatible LLM (`OpenAI`, `Gemini`, `Groq`, or local `Ollama`) to cite sources inline as `[1]`, `[2]` and refuse unsupported claims.
- **3-Panel Verification UI:** React + TypeScript dashboard where clicking any `[n]` badge highlights the exact source filename, page number, paragraph index, RRF score, and paragraph text.
- **Automated Retrieval Evals (`pytest`):** Measures **Recall@5** and **MRR** across a 16-question benchmark and persists results to `eval_runs`.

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

## API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Service liveness check |
| `POST` | `/api/documents/upload` | Upload, parse, embed, and index a `.pdf` (max 20 MB) |
| `GET` | `/api/documents` | List indexed documents ordered newest-first |
| `POST` | `/api/search` | Run hybrid `pgvector` + `tsvector` RRF search |
| `POST` | `/api/ask` | Generate a grounded answer with indexed `citations` |
| `GET` | `/api/evals/latest` | Fetch the latest `Recall@5` and `MRR` eval run |

---

## Retrieval Eval & Test Metrics

| Suite | Scope | Result |
| --- | --- | --- |
| Retrieval Evals (`pytest -m eval`) | 16 queries across 3 multi-page PDFs (12 pages) | **Recall@5: `1.000`** · **MRR: `1.000`** |
| Unit & API Tests (`pytest -m "not eval"`) | RRF math, PDF chunking, FastAPI `TestClient` | **10 passed** |
| Linting & Frontend Build | `ruff check .`, `oxlint`, `tsc -b && vite build` | **0 errors, 0 warnings** |

---

## Project Structure

```text
CiteVault/
├── docker-compose.yml                 # One-command full-stack setup (db + backend + frontend)
├── LICENSE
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
│   │   ├── api/                       # Route handlers (documents, search, qa, evals)
│   │   ├── db/                        # SQLAlchemy 2.0 engine, SessionLocal, ORM models
│   │   ├── schemas/                   # Pydantic v2 request/response contracts
│   │   └── services/                  # pdf_parser, embeddings, search (RRF), qa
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

## Quick Start (One Command with Docker)

Run PostgreSQL (`pgvector`), database migrations, 2 pre-loaded sample PDFs, the FastAPI backend, and the React UI with a single command:

```bash
git clone https://github.com/SushankAD/CiteVault.git
cd CiteVault
LLM_API_KEY=your-openai-compatible-key docker compose up --build
```

- **Frontend UI:** `http://localhost:5173`
- **Swagger API Docs:** `http://localhost:8000/docs`

*(Omitting `LLM_API_KEY` still starts the full UI, PDF upload/indexing, `/api/search`, and eval metrics. For local Ollama, pass `LLM_BASE_URL=http://host.docker.internal:11434/v1`.)*

---

## Local Development (Without Full Docker)

### 1. Start PostgreSQL 16 (`pgvector`)
```bash
docker compose up -d db
```

### 2. Backend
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

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. Tests & Linters
```bash
cd backend
ruff check .
pytest -v -m "not eval"            # Fast unit + API integration tests (no DB required)
pytest -v -s tests/test_evals.py   # Retrieval eval suite (requires Postgres)
```

---

## Deployment

1. **Database:** Provision PostgreSQL 16 with `pgvector` enabled.
2. **Backend (Render / Railway):** Deploy `./backend` via `backend/Dockerfile` with `DATABASE_URL`, `LLM_API_KEY` (and optional `LLM_MODEL`, `LLM_BASE_URL`), and `CORS_ORIGINS=["https://your-app.vercel.app"]`, then run `python -m scripts.seed_samples`.
3. **Frontend (Vercel):** Deploy `./frontend` with `VITE_API_URL=https://your-backend-url`.
