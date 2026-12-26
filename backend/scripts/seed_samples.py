"""Idempotent script to pre-load 2 sample PDFs and baseline eval metrics."""

import json
from pathlib import Path

from sqlalchemy import select

from app.db.models import Document, EvalRun
from app.db.session import SessionLocal
from app.services.evals import ingest_pdf_into_db, run_retrieval_eval

BACKEND_DIR = Path(__file__).resolve().parent.parent
TESTS_DIR = BACKEND_DIR / "tests"
FIXTURES_DIR = TESTS_DIR / "fixtures"
EVAL_DATASET_PATH = TESTS_DIR / "eval_dataset.json"
SAMPLE_FILES = [
    "fastapi_postgres_handbook.pdf",
    "hybrid_search_architecture.pdf",
]


def seed_samples() -> None:
    """Insert sample PDFs and record a real baseline eval run if missing."""
    with SessionLocal() as db:
        for filename in SAMPLE_FILES:
            existing = db.scalar(
                select(Document.id).where(Document.filename == filename)
            )
            if existing is not None:
                print(f"Skipping {filename} (already seeded).")
                continue

            pdf_path = FIXTURES_DIR / filename
            doc = ingest_pdf_into_db(
                db, filename, pdf_path.read_bytes(), is_public=True
            )
            print(f"Seeded {doc.filename} ({doc.page_count} pages).")

        existing_eval = db.scalar(select(EvalRun.id).limit(1))
        if existing_eval is None and EVAL_DATASET_PATH.exists():
            all_cases = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
            sample_cases = [
                case for case in all_cases if case["expected_filename"] in SAMPLE_FILES
            ]
            if sample_cases:
                eval_run = run_retrieval_eval(
                    db,
                    cases=sample_cases,
                    run_name="hybrid_rrf_sample_baseline",
                    top_k=5,
                )
                print(
                    f"Recorded eval run ({eval_run.total_cases} cases): "
                    f"Recall@5={eval_run.recall_at_5:.3f}, MRR={eval_run.mrr:.3f}"
                )


if __name__ == "__main__":
    seed_samples()
