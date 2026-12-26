# CiteVault

[Try the public demo](https://citevault-demo.vercel.app/) · [Owner sign-in](https://citevault-pi.vercel.app/) · [API reference](#api-reference)

[![CI](https://github.com/SushankAD/CiteVault/actions/workflows/ci.yml/badge.svg)](https://github.com/SushankAD/CiteVault/actions/workflows/ci.yml)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-336791?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-TypeScript-61DAFB?logo=react&logoColor=black)

**CiteVault** is a full-stack hybrid-search document Q&A engine for dense PDFs. It extracts PDFs into page- and paragraph-indexed chunks inside PostgreSQL (`pgvector` + `tsvector`), fuses semantic and keyword rankings using Reciprocal Rank Fusion (RRF), and returns grounded LLM answers with clickable `[1]`, `[2]` citations tied directly to the exact source paragraph.

---

## Demo

Open the [public demo](https://citevault-demo.vercel.app/) without signing in. Choose **Upload PDFs**, select your own text-based PDFs, then ask a question and click a citation to inspect its source. The demo starts empty and uses a separate database. Each browser tab has its own session, with up to five PDFs at a time, 20 MiB and 1,000 text chunks per PDF. Access expires one hour after upload. Expired rows are cleaned up on subsequent uploads. Questions and relevant passages go to the configured AI provider.

The library contains **8 indexed PDFs, 63 pages, and 414 chunks**. With `6T-Parallel Circuits.pdf` selected, I asked **What happens to the voltage across each branch of a parallel circuit?** CiteVault answered that the voltage is identical across each branch. Clicking citation **[3]** highlights the supporting paragraph on page 3.

![CiteVault showing eight indexed PDFs, the parallel circuit answer, and citation 3 highlighted on page 3](docs/citation-preview.jpg)

## Try the local demo

The local demo includes two sample PDFs. Visitors can search and ask questions about these samples. The owner can sign in to upload PDFs, search private documents, and delete documents. New uploads are private by default. The owner key stays in memory until you sign out or refresh the page.

Public searches and questions share a limit of 10 requests per visitor per minute. The demo accepts up to 60 public questions per minute in total. The API returns HTTP 429 when a limit is reached.

After signing in, choose **Upload PDFs** and select one or more files. CiteVault indexes them in order, with a 20 MiB limit per PDF. If a file fails, the remaining files continue and the app lists the failed filenames.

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
| `POST` | `/api/documents/upload` | Upload, parse, embed, and index a `.pdf` (max 20 MiB, owner only) |
| `POST` | `/api/owner` | Validate an owner key supplied as a bearer token |
| `GET` | `/api/documents` | List visible documents, newest first |
| `GET` | `/api/documents/{id}/pages/{page}` | Read the extracted text of a visible page |
| `DELETE` | `/api/documents/{id}` | Delete a document and its chunks, owner only |
| `POST` | `/api/documents/upload/{upload_id}/{part}` | Stage a 4 MiB upload part, owner only |
| `POST` | `/api/search` | Run hybrid `pgvector` + `tsvector` RRF search |
| `POST` | `/api/ask` | Generate a grounded answer with indexed `citations` |
| `GET` | `/api/evals/latest` | Fetch the latest `Recall@5` and `MRR` eval run |

---

## Retrieval Eval & Test Metrics

| Suite | Scope | Result |
| --- | --- | --- |
| Retrieval Evals (`pytest -m eval`) | 16 queries across 3 multi-page PDFs (12 pages) | **Recall@5: `1.000`** · **MRR: `1.000`** |
| Unit & API Tests (`pytest -m "not eval"`) | RRF math, PDF chunking, FastAPI `TestClient` | **17 passed** |
| Linting & Frontend Build | `ruff check .`, `oxlint`, `tsc -b && vite build` | **Passed** |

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
export OWNER_KEY="$(python3 -c 'import secrets; print(secrets.token_urlsafe(32))')"
LLM_API_KEY=your-openai-compatible-key docker compose up --build
```

- **Frontend UI:** `http://localhost:5173`
- **Swagger API Docs:** `http://localhost:8000/docs`

Use **Owner sign in** and the value of `OWNER_KEY` from your local shell to manage documents. Keep this key outside the repository. With no owner key configured, only the local demo serves public samples. Search works without an LLM key. For local Ollama, set `LLM_BASE_URL=http://host.docker.internal:11434/v1`.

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
python scripts/download_model.py
cp .env.example .env
# Set OWNER_KEY in backend/.env for uploads and deletion.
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

The production library requires the owner key for all document, search, Q&A and evaluation endpoints. Only the health check is public. The local demo opts into public sample access and interactive API docs using `PUBLIC_DEMO=true` and `ENABLE_API_DOCS=true`. Both settings default to false on the backend. The Vercel frontend uses `VITE_PRIVATE_LIBRARY=true` to display the sign-in form on launch.

Store `OWNER_KEY`, `DATABASE_URL` and `LLM_API_KEY` as sensitive environment variables in the backend project. Keep recovery copies in a password manager. The owner key is the only credential used to sign into CiteVault. Questions and retrieved passages go to your configured LLM provider.


The live app uses two Vercel projects and Neon PostgreSQL with pgvector. The frontend forwards API requests to the FastAPI service through same-origin rewrites. The backend runs the ONNX version of all-MiniLM-L6-v2 on CPU.

1. **Neon** — Set `DATABASE_URL` in the backend environment, then run `alembic upgrade head` from `backend/`. Run `python scripts/download_model.py` before building. On a fresh database, `python -m scripts.seed_samples` creates the public sample library. Existing documents default to private.
2. **Vercel API** — Deploy `backend/` with `vercel deploy --prod`. Set `DATABASE_URL`, `OWNER_KEY`, `LLM_API_KEY` and any provider-specific `LLM_MODEL` or `LLM_BASE_URL` in the backend project. Keep these values out of the frontend build.
3. **Vercel frontend** — Point the rewrites in `frontend/vercel.json` at your API and deploy `frontend/` with `vercel deploy --prod`. The client splits PDFs larger than 4 MiB into requests that fit the platform limit. The full PDF must be at most 20 MiB.

For the public upload demo, use a separate database and API project with `VISITOR_DEMO=true`, no owner key, and no sample seeding. Run the migrations before deploying. Build the demo frontend with `VITE_VISITOR_DEMO=true`, `VITE_PRIVATE_LIBRARY=false`, and rewrites pointing to the demo API. The browser sends a per-tab session identifier in `X-Demo-Session`. The demo uses CLI deployments. Redeploy the affected project after changes.
