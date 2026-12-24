import json
from pathlib import Path

import pytest

from app.db.models import Document
from app.db.session import SessionLocal
from app.services.evals import ingest_pdf_into_db, run_retrieval_eval

TESTS_DIR = Path(__file__).resolve().parent
FIXTURES_DIR = TESTS_DIR / "fixtures"
EVAL_DATASET_PATH = TESTS_DIR / "eval_dataset.json"


@pytest.mark.eval
def test_hybrid_search_eval_metrics() -> None:
    """Evaluate hybrid_search_rrf Recall@5 and MRR against the benchmark dataset."""
    cases = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
    assert len(cases) >= 15

    created_doc_ids = []
    with SessionLocal() as db:
        try:
            for pdf_path in sorted(FIXTURES_DIR.glob("*.pdf")):
                doc = ingest_pdf_into_db(db, pdf_path.name, pdf_path.read_bytes())
                created_doc_ids.append(doc.id)

            eval_run = run_retrieval_eval(
                db, cases=cases, run_name="hybrid_rrf_baseline", top_k=5
            )
            print(
                f"\nEval Results ({eval_run.total_cases} cases): "
                f"Recall@5={eval_run.recall_at_5:.3f}, MRR={eval_run.mrr:.3f}"
            )
            assert eval_run.recall_at_5 >= 0.80, (
                f"Recall@5 {eval_run.recall_at_5:.3f} fell below 0.80 threshold"
            )
        finally:
            for doc_id in created_doc_ids:
                doc = db.get(Document, doc_id)
                if doc is not None:
                    db.delete(doc)
            db.commit()
