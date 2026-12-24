import json
from pathlib import Path

import pytest
from sqlalchemy import func

from app.db.models import Chunk, Document, EvalRun
from app.db.session import SessionLocal
from app.services.embeddings import embed_texts
from app.services.pdf_parser import parse_pdf
from app.services.search import hybrid_search_rrf

TESTS_DIR = Path(__file__).resolve().parent
FIXTURES_DIR = TESTS_DIR / "fixtures"
EVAL_DATASET_PATH = TESTS_DIR / "eval_dataset.json"


def compute_recall_at_k(ranks: list[int | None], k: int = 5) -> float:
    """Fraction of queries where the expected source appears within the top k."""
    if not ranks:
        return 0.0
    hits = sum(1 for rank in ranks if rank is not None and rank <= k)
    return hits / len(ranks)


def compute_mrr(ranks: list[int | None]) -> float:
    """Mean Reciprocal Rank across all evaluation queries."""
    if not ranks:
        return 0.0
    return sum(1.0 / rank if rank is not None else 0.0 for rank in ranks) / len(ranks)


def _find_matching_rank(
    results: list, expected_filename: str, expected_page: int
) -> int | None:
    """Return 1-based rank of the first result matching filename and page, or None."""
    for rank, item in enumerate(results, start=1):
        if item.filename == expected_filename and item.page_number == expected_page:
            return rank
    return None


@pytest.mark.eval
def test_hybrid_search_eval_metrics() -> None:
    """Evaluate hybrid_search_rrf Recall@5 and MRR against the benchmark dataset."""
    cases = json.loads(EVAL_DATASET_PATH.read_text(encoding="utf-8"))
    assert len(cases) >= 15

    created_doc_ids = []
    with SessionLocal() as db:
        try:
            for pdf_path in sorted(FIXTURES_DIR.glob("*.pdf")):
                parsed = parse_pdf(pdf_path.read_bytes())
                embeddings = embed_texts([c.content for c in parsed.chunks])

                doc = Document(filename=pdf_path.name, page_count=parsed.page_count)
                db.add(doc)
                db.flush()
                created_doc_ids.append(doc.id)

                db.add_all(
                    [
                        Chunk(
                            document_id=doc.id,
                            page_number=chunk.page_number,
                            paragraph_index=chunk.paragraph_index,
                            content=chunk.content,
                            embedding=embedding,
                            search_tsv=func.to_tsvector("english", chunk.content),
                        )
                        for chunk, embedding in zip(
                            parsed.chunks, embeddings, strict=True
                        )
                    ]
                )
            db.commit()

            ranks: list[int | None] = []
            for case in cases:
                results = hybrid_search_rrf(db, query_text=case["question"], top_k=5)
                rank = _find_matching_rank(
                    results,
                    expected_filename=case["expected_filename"],
                    expected_page=case["expected_page"],
                )
                ranks.append(rank)

            recall_at_5 = compute_recall_at_k(ranks, k=5)
            mrr = compute_mrr(ranks)

            eval_run = EvalRun(
                run_name="hybrid_rrf_baseline",
                recall_at_5=recall_at_5,
                mrr=mrr,
                total_cases=len(cases),
            )
            db.add(eval_run)
            db.commit()

            print(
                f"\nEval Results ({len(cases)} cases): "
                f"Recall@5={recall_at_5:.3f}, MRR={mrr:.3f}"
            )
            assert recall_at_5 >= 0.80, (
                f"Recall@5 {recall_at_5:.3f} fell below 0.80 threshold"
            )
        finally:
            for doc_id in created_doc_ids:
                doc = db.get(Document, doc_id)
                if doc is not None:
                    db.delete(doc)
            db.commit()
