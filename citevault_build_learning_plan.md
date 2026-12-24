# CiteVault — Detailed 6-Phase (6-Day) Build & Mastery Plan

> **Mission:** Build, test, and deploy **CiteVault** (a Hybrid-Search Document Q&A Engine) in **6 Days (Dec 24 – Dec 29)** while genuinely mastering every layer of the stack—**Python, FastAPI, PostgreSQL (`pgvector`), Hybrid Search, Automated Evals (`pytest`), React/TypeScript, Docker, and CI/CD**—so you can explain every line and design decision in a technical interview.

---

## 1. System Overview & Architecture

**CiteVault** solves a real problem: searching dense 100-page PDFs (textbooks, research papers, API docs) with `Ctrl+F` only matches exact words, while pasting into a generic AI chatbot risks hallucinations with no verifiable source.

### End-to-End Data Flow
1. **Ingestion (`POST /api/documents/upload`):** User uploads a PDF $\rightarrow$ FastAPI extracts text page-by-page $\rightarrow$ splits it into clean paragraphs with exact `page_number` and `paragraph_index` $\rightarrow$ generates vector embeddings $\rightarrow$ stores text, embeddings, and full-text search vectors in PostgreSQL.
2. **Hybrid Retrieval (`POST /api/search`):** User asks a question $\rightarrow$ PostgreSQL runs **two searches in parallel**:
   * **Semantic Search** (`pgvector` cosine distance) to match *meaning*.
   * **Keyword Search** (PostgreSQL `tsvector` / `ts_rank`) to match *exact technical terms*.
   * Both ranked lists are merged using **Reciprocal Rank Fusion (RRF)**.
3. **Grounded Q&A (`POST /api/ask`):** Top-$k$ chunks are passed to an LLM with strict instructions to answer *only* using those chunks and cite them inline as `[1]`, `[2]`.
4. **Verification UI (React/TypeScript):** Clicking `[1]` highlights the exact source paragraph, page number, and similarity score in the right-hand verification panel.
5. **Automated Evals (`pytest`):** A test suite runs 15–20 real questions against your retrieval engine and mathematically grades **Recall@5** and **MRR** so you can prove your search works.

### Tech Stack
* **Backend:** Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, `pypdf` / `pdfplumber`, `pytest`
* **Database:** PostgreSQL 16 + `pgvector` extension
* **Frontend:** React 18, TypeScript, Vite, Tailwind CSS
* **DevOps:** Docker, Docker Compose, GitHub Actions CI, Render/Railway + Vercel

---

## 2. How to Work With a VS Code Coding Agent (Without Losing Understanding)

Paste these rules into your VS Code agent (`.cursorrules`, `CLAUDE.md`, or chat instructions) before starting:

1. **Explain Before Editing:** For every task, the agent must first explain *what* it is about to build and *why* in 3–5 bullet points, then wait for your "go ahead."
2. **One Micro-Task at a Time:** Never ask the agent to "build Phase 1." Work one file or one function at a time.
3. **Own the Core Engineering:** Let the agent scaffold boilerplate (Dockerfiles, Tailwind CSS, TypeScript interfaces, Alembic config). **You** must actively read, trace, or write the core logic: the **PDF chunker**, the **RRF hybrid search**, and the **`pytest` eval metrics**.
4. **The "Explain It to Anyone" Gate:** You are not allowed to move to the next phase until you can answer that phase's mastery questions *out loud* without looking at the code.

---

## Phase 1 (Day 1 — Dec 24): Environment, PostgreSQL Schema & PDF Ingestion

### The Goal
Set up a clean, production-style FastAPI + PostgreSQL (`pgvector`) repository, run your first database migration, and build a working PDF upload endpoint that parses a PDF into structured paragraphs stored in PostgreSQL.

### Core Concepts You Must Learn Today
* **Why Docker Compose for Local Dev:** Running PostgreSQL with `pgvector` inside Docker guarantees your database matches production and avoids "it works on my machine" OS installation bugs.
* **ORM (SQLAlchemy) vs. Migrations (Alembic):** SQLAlchemy lets you define database tables as Python classes. **Alembic** tracks *changes* to those tables over time (like Git for your database schema) so you never have to manually run `ALTER TABLE` in production.
* **Why Chunking Matters:** You cannot embed an entire 100-page PDF into a single vector—its meaning gets diluted, and it won't fit in an LLM context window. Splitting by paragraph (with a max character/token cap) keeps each chunk focused on one idea while preserving exact `page_number` and `paragraph_index` for citations.
* **Pydantic Validation:** FastAPI uses Pydantic models to validate incoming requests and outgoing JSON responses automatically, catching bad data before it hits your database.

### Database Schema (3 Tables)
1. `documents`: `id (UUID, PK)`, `filename (str)`, `page_count (int)`, `created_at (timestamp)`
2. `chunks`: `id (UUID, PK)`, `document_id (UUID, FK -> documents.id ON DELETE CASCADE)`, `page_number (int)`, `paragraph_index (int)`, `content (text)`, `embedding (vector(1536) or vector(384))`, `search_tsv (tsvector)`
3. `eval_runs`: `id (UUID, PK)`, `run_name (str)`, `recall_at_5 (float)`, `mrr (float)`, `total_cases (int)`, `created_at (timestamp)`

### Step-by-Step Build Tasks
1. Create the monorepo folders: `/backend` and `/frontend`, plus a root `docker-compose.yml` using the `pgvector/pgvector:pg16` image.
2. Initialize the Python virtual environment (`venv`) and install `fastapi`, `uvicorn`, `sqlalchemy`, `psycopg[binary]`, `pgvector`, `alembic`, `pypdf`, `python-multipart`.
3. Create `backend/app/db/session.py` (database engine + `get_db` dependency) and `backend/app/db/models.py` (the 3 tables above).
4. Initialize Alembic (`alembic init alembic`), enable the `vector` extension in your first migration (`CREATE EXTENSION IF NOT EXISTS vector;`), and run `alembic upgrade head`.
5. Build `backend/app/services/pdf_parser.py`: takes raw PDF bytes, loops through pages, cleans whitespace, splits into paragraphs, and returns a list of `{ page_number, paragraph_index, content }`.
6. Build `POST /api/documents/upload` in `backend/app/api/documents.py` and test it in FastAPI Swagger (`/docs`) with a real PDF.

### Mastery Check (Explain Out Loud Before Day 2)
1. *What is the difference between SQLAlchemy and Alembic, and why do production teams use migrations instead of `Base.metadata.create_all()`?*
2. *Why did we add `ON DELETE CASCADE` to `chunks.document_id`?*
3. *How does our PDF chunker ensure we can later highlight the exact page and paragraph in the UI?*

### VS Code Agent Starter Prompt (Phase 1)
> "Read `CITEVAULT_PLAN.md`. We are starting **Phase 1 (Day 1)**. Follow Section 2 rules: explain your plan first and work in small steps. Start by proposing the `/backend` folder structure and `docker-compose.yml` for PostgreSQL 16 with `pgvector`. Wait for my approval before creating files."

---

## Phase 2 (Day 2 — Dec 25): Embeddings, Indexing & Hybrid Search (RRF)

### The Goal
Turn every stored paragraph into a searchable vector and full-text index, then build a **Hybrid Search** engine that combines semantic meaning and exact keyword matching.

### Core Concepts You Must Learn Today
* **Vector Embeddings & Cosine Similarity:** An embedding model turns text into a list of numbers (e.g., 384 or 1536 floats) representing its *meaning*. Two chunks with similar meanings point in similar directions in vector space. In `pgvector`, cosine distance is $1 - \cos(\theta)$, so smaller distance = higher similarity.
* **Why Pure Vector Search Fails:** Vector search is great for concepts (*"how do we prevent duplicate payments?"*), but terrible for exact codes, acronyms, or variable names (*"error code E-4092"* or *"HNSW `m` parameter"*).
* **PostgreSQL Full-Text Search (`tsvector` + `GIN` index):** PostgreSQL natively tokenizes text into stems (e.g., "running" $\rightarrow$ "run") stored in a `tsvector` column and ranked with `ts_rank`.
* **HNSW Index (`pgvector`):** Without an index, vector search scans every single row ($O(N)$). An **HNSW (Hierarchical Navigable Small World)** graph index enables fast Approximate Nearest Neighbor (ANN) search in sub-linear time.
* **Reciprocal Rank Fusion (RRF):** Vector scores (0 to 1) and keyword scores (unbounded) are on different scales, so you can't just add them. RRF merges them cleanly using only their **rank position** in each list:
  $$\text{RRF}(d) = \frac{1}{k + \text{rank}_{\text{vector}}(d)} + \frac{1}{k + \text{rank}_{\text{keyword}}(d)}$$
  where $k = 60$ is a standard smoothing constant. A chunk that ranks high in *both* lists floats to the top.

### Step-by-Step Build Tasks
1. Build `backend/app/services/embeddings.py` to generate embeddings for a list of text chunks (using OpenAI `text-embedding-3-small` or local `sentence-transformers/all-MiniLM-L6-v2` for \$0 cost).
2. Update `POST /api/documents/upload` so every chunk is saved with its `embedding` and its PostgreSQL `search_tsv` (`to_tsvector('english', content)`).
3. Create an Alembic migration adding a `GIN` index on `chunks.search_tsv` and an `HNSW` index on `chunks.embedding`.
4. Build `backend/app/services/search.py` with three clean functions:
   * `vector_search(db, query_embedding, top_k)`
   * `keyword_search(db, query_text, top_k)`
   * `hybrid_search_rrf(db, query_text, top_k)` (implements the RRF formula above).
5. Create `POST /api/search` returning the top-$k$ chunks with `document_id`, `filename`, `page_number`, `paragraph_index`, `content`, and `rrf_score`.

### Mastery Check (Explain Out Loud Before Day 3)
1. *Why did we build Hybrid Search instead of just using `pgvector` alone?*
2. *Why can't we just add the vector similarity score and the PostgreSQL `ts_rank` score together, and how does RRF solve that?*
3. *Why did we choose PostgreSQL + `pgvector` instead of a separate vector database like Pinecone?* (Hint: single source of truth, ACID transactions, no data sync drift between metadata and vectors.)

### VS Code Agent Starter Prompt (Phase 2)
> "We are starting **Phase 2 (Day 2)** of `CITEVAULT_PLAN.md`. First, explain the tradeoffs between using local `sentence-transformers` vs. OpenAI embeddings for `backend/app/services/embeddings.py`, and wait for my choice before writing code."

---

## Phase 3 (Day 3 — Dec 26): Grounded Cited Q&A & Automated `pytest` Evals

### The Goal
Build the cited Q&A endpoint (`POST /api/ask`) that forces the LLM to ground every claim in retrieved chunks, and build an automated `pytest` evaluation harness that measures your retrieval accuracy.

### Core Concepts You Must Learn Today
* **Retrieval-Augmented Generation (RAG) Grounding:** Instead of letting an LLM answer from memory, we inject the top-$k$ retrieved chunks labeled `[1]`, `[2]`, `[3]` into the prompt and instruct the model: *"Answer using ONLY the provided sources. Cite every claim with `[n]`. If the answer is not in the sources, say you don't know."*
* **Structured API Contracts:** Returning `{ "answer": "...", "citations": [...] }` decouples the LLM text from the source metadata so the frontend can safely render clickable badges and highlight exact paragraphs.
* **Why AI Needs Automated Evals:** Changing chunk size from 500 to 1,000 characters or tweaking RRF weights can silently break search quality. An evaluation suite turns "it feels better" into hard engineering metrics:
  * **Recall@5:** The percentage of test questions where the *correct* source page/chunk appears anywhere in the top 5 results.
  * **MRR (Mean Reciprocal Rank):** Rewards putting the right source at #1 instead of #5:
    $$\text{MRR} = \frac{1}{|Q|} \sum_{i=1}^{|Q|} \frac{1}{\text{rank}_i}$$
    If the right chunk is rank 1, it scores $1.0$; rank 2 scores $0.5$; rank 5 scores $0.2$.

### Step-by-Step Build Tasks
1. Build `backend/app/services/qa.py`: calls `hybrid_search_rrf`, formats chunks as `[1] (Filename, Page X): ...`, calls the LLM API, and returns structured `AnswerResponse` (answer + citation metadata).
2. Create `POST /api/ask` and `GET /api/documents` (to list uploaded PDFs) and `GET /api/evals/latest` (to show the latest eval score in the UI).
3. Pick 2–3 real PDFs (e.g., a CS textbook chapter, FastAPI docs, or a research paper) and create `backend/tests/eval_dataset.json` with 15–20 real questions and their expected `filename` + `page_number`.
4. Write `backend/tests/test_evals.py`: runs every question through `hybrid_search_rrf`, calculates **Recall@5** and **MRR**, saves the run to the `eval_runs` table, and asserts `recall_at_5 >= 0.80`.
5. Run `pytest` and record your real baseline metrics!

### Mastery Check (Explain Out Loud Before Day 4)
1. *How does CiteVault prevent or expose LLM hallucinations compared to a normal chatbot?*
2. *What is the difference between Recall@5 and MRR, and why do we track both?*
3. *If your Recall@5 drops from 90% to 65% after a change, what 3 things would you inspect first?* (Chunk size/overlap, embedding model, RRF weighting/keyword tokenization.)

### VS Code Agent Starter Prompt (Phase 3)
> "We are starting **Phase 3 (Day 3)** of `CITEVAULT_PLAN.md`. Let's design the Pydantic request/response schemas for `POST /api/ask` first so the frontend will have everything it needs to highlight exact citations. Show me the schemas and wait for my approval."

---

## Phase 4 (Day 4 — Dec 27): React + TypeScript 3-Panel Verification UI

### The Goal
Build a clean, recruiter-ready dark-mode dashboard in React + TypeScript where users can upload PDFs, ask questions, click `[1]` citations, and immediately verify the highlighted source paragraph.

### Core Concepts You Must Learn Today
* **Type-Safe API Client:** Defining TypeScript interfaces (`Document`, `Citation`, `AskResponse`, `EvalRun`) that mirror your Pydantic schemas catches bugs at compile time.
* **CORS (Cross-Origin Resource Sharing):** Understanding why FastAPI needs `CORSMiddleware` so your Vite frontend (`localhost:5173`) can talk to your FastAPI backend (`localhost:8000`).
* **Component State & Citation Linking:** Parsing inline `[1]`, `[2]` markers in the answer text into interactive `<button>` elements that update `activeCitation` state and scroll/highlight the right-hand source panel.

### Step-by-Step Build Tasks
1. Scaffold `/frontend` with Vite (`react-ts`) and Tailwind CSS.
2. Add `CORSMiddleware` to FastAPI in `backend/app/main.py`.
3. Create `frontend/src/api/client.ts` with typed functions: `uploadDocument`, `listDocuments`, `askQuestion`, `getLatestEval`.
4. Build the 3-panel layout:
   * **Left Panel (`DocumentSidebar.tsx`):** Lists uploaded PDFs (filename, page count) + file upload button with loading spinner.
   * **Center Panel (`ChatPanel.tsx`):** Question input, conversation history, and answer renderer that turns `[1]`, `[2]` into clickable purple/green badges.
   * **Right Panel (`SourceViewer.tsx`):** Displays the clicked citation's exact filename, page number, paragraph index, RRF/similarity score, and highlighted paragraph text—plus a compact footer card showing your latest `pytest` Recall@5 & MRR score.
5. Test the full loop locally: Upload PDF $\rightarrow$ Ask Question $\rightarrow$ Click `[1]` $\rightarrow$ See Source Highlighted.

### Mastery Check (Explain Out Loud Before Day 5)
1. *What is CORS, and why did we have to configure `CORSMiddleware` in FastAPI?*
2. *Walk through what happens in React state from the moment a user clicks `[2]` in the chat panel to the source paragraph lighting up on the right.*

### VS Code Agent Starter Prompt (Phase 4)
> "We are starting **Phase 4 (Day 4)** of `CITEVAULT_PLAN.md`. First, add `CORSMiddleware` to FastAPI, then create `frontend/src/types/api.ts` matching our backend Pydantic models. Show me the types first before building UI components."

---

## Phase 5 (Day 5 — Dec 28): Testing, Edge-Case Hardening & GitHub Actions CI

### The Goal
Make your codebase resilient to real-world bad inputs and add automated testing + Continuous Integration (CI) so every GitHub push is automatically verified.

### Core Concepts You Must Learn Today
* **Unit Tests vs. Integration Tests:** Unit tests test pure functions in isolation (like the RRF math or PDF paragraph splitting) in milliseconds. Integration tests use FastAPI's `TestClient` to test full HTTP request/response cycles.
* **Defensive Backend Engineering:** Never trust client input. Validate file extensions (`.pdf` only), enforce max file size (e.g., 20MB), handle empty/scanned PDFs gracefully with clear `400`/`422` HTTP status codes, and handle zero search results cleanly.
* **CI/CD (GitHub Actions):** Automating `pytest` and linting (`ruff`) on every push proves to recruiters that you follow real software engineering workflows.

### Step-by-Step Build Tasks
1. Write unit tests in `backend/tests/test_pdf_parser.py` (normal PDF, empty page, messy whitespace) and `backend/tests/test_rrf.py` (verify RRF ranking math deterministically).
2. Write FastAPI integration tests in `backend/tests/test_api.py` covering `/health`, invalid file upload (`400`), and `/search`.
3. Add defensive checks in `/upload` (file type, file size limit, empty text extraction error) and clean error banners in the React UI.
4. Create `.github/workflows/ci.yml` that installs dependencies, runs `ruff check`, and runs `pytest` on every push to `main`.
5. Push to GitHub and verify the green CI checkmark.

### Mastery Check (Explain Out Loud Before Day 6)
1. *What is the difference between a `400 Bad Request`, `422 Unprocessable Entity`, and `500 Internal Server Error` in FastAPI?*
2. *Why do we separate fast unit tests from slower LLM/eval tests in CI?*

### VS Code Agent Starter Prompt (Phase 5)
> "We are starting **Phase 5 (Day 5)** of `CITEVAULT_PLAN.md`. Let's write deterministic unit tests for our RRF ranking function in `backend/tests/test_rrf.py` first. Explain the 3 test cases we should include before writing the file."

---

## Phase 6 (Day 6 — Dec 29): Dockerization, Live Deployment & Interview Readiness

### The Goal
Deploy **CiteVault** to a live public URL with 2 pre-loaded sample PDFs (so recruiters can test it in 10 seconds without uploading anything), write a strong `README.md`, and update your résumé.

### Core Concepts You Must Learn Today
* **Production Containerization:** Writing a clean `Dockerfile` for FastAPI (installing dependencies cleanly, running Alembic migrations on startup, serving with `uvicorn`).
* **Environment Variables & Secrets:** Never hardcode `DATABASE_URL` or API keys. Use `.env` locally and platform environment variables in production.
* **Framing Engineering Impact on a Résumé:** Recruiters scan for *Action + Tech + Quantified Result* (e.g., *"Engineered a hybrid-search document retrieval API using FastAPI and PostgreSQL (`pgvector`), achieving 92% Recall@5 and 0.86 MRR across automated `pytest` retrieval evals"*).

### Step-by-Step Build Tasks
1. Write `backend/Dockerfile` and verify the container builds and runs locally.
2. Deploy PostgreSQL (`pgvector`) + FastAPI backend (e.g., Render or Railway) and React frontend (Vercel), connecting them via environment variables (`VITE_API_URL`, `DATABASE_URL`).
3. Pre-load 2 clean, interesting sample PDFs into your live production database so any recruiter visiting the link can ask a question immediately.
4. Write a crisp `README.md` with:
   * A 2-sentence problem statement + live demo link.
   * A simple ASCII/Mermaid architecture diagram.
   * Your real `pytest` **Recall@5** and **MRR** metrics.
   * Local Docker setup instructions.
5. Update your résumé with CiteVault, send your **USMEXA** follow-up email with the live link + repo, and submit your **Dec 31 (Chamberlain Group)** and **Jan 2 (Garmin)** applications.

### Final Interview-Ready Check (Your 60-Second Pitch)
Before you send a single application, practice answering this out loud in 60 seconds:
> *"Tell me about CiteVault—what problem does it solve, why did you build it that way, and what was the hardest engineering decision you made?"*

### VS Code Agent Starter Prompt (Phase 6)
> "We are on **Phase 6 (Day 6)** of `CITEVAULT_PLAN.md`. Help me write a clean production `backend/Dockerfile` that installs dependencies, runs `alembic upgrade head`, and starts `uvicorn`. Explain each line of the Dockerfile before creating it."