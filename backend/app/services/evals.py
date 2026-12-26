from sqlalchemy import func
from sqlalchemy.orm import Session

from app.db.models import Chunk, Document, EvalRun
from app.services.embeddings import embed_texts
from app.services.pdf_parser import parse_pdf
from app.services.search import SearchResult, hybrid_search_rrf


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


def find_matching_rank(
    results: list[SearchResult], expected_filename: str, expected_page: int
) -> int | None:
    """Return 1-based rank of the first result matching filename and page, or None."""
    for rank, item in enumerate(results, start=1):
        if item.filename == expected_filename and item.page_number == expected_page:
            return rank
    return None


def ingest_pdf_into_db(
    db: Session, filename: str, pdf_bytes: bytes, *, is_public: bool = False
) -> Document:
    """Parse, embed, and store a PDF document and its chunks in PostgreSQL."""
    parsed = parse_pdf(pdf_bytes)
    embeddings = embed_texts([c.content for c in parsed.chunks])

    doc = Document(filename=filename, page_count=parsed.page_count, is_public=is_public)
    db.add(doc)
    db.flush()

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
            for chunk, embedding in zip(parsed.chunks, embeddings, strict=True)
        ]
    )
    db.commit()
    return doc


def run_retrieval_eval(
    db: Session, cases: list[dict], run_name: str, top_k: int = 5
) -> EvalRun:
    """Execute hybrid_search_rrf across benchmark cases and record an EvalRun."""
    ranks: list[int | None] = []
    for case in cases:
        results = hybrid_search_rrf(db, query_text=case["question"], top_k=top_k)
        ranks.append(
            find_matching_rank(
                results,
                expected_filename=case["expected_filename"],
                expected_page=case["expected_page"],
            )
        )

    eval_run = EvalRun(
        run_name=run_name,
        recall_at_5=compute_recall_at_k(ranks, k=top_k),
        mrr=compute_mrr(ranks),
        total_cases=len(cases),
    )
    db.add(eval_run)
    db.commit()
    db.refresh(eval_run)
    return eval_run
