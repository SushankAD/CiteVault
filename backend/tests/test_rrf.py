import uuid

import pytest

from app.services.search import RankedChunk, compute_rrf_scores


def _make_chunk(
    chunk_id: uuid.UUID,
    doc_id: uuid.UUID,
    page: int = 1,
    paragraph: int = 0,
    content: str = "sample",
    score: float = 0.5,
) -> RankedChunk:
    return RankedChunk(
        chunk_id=chunk_id,
        document_id=doc_id,
        filename="sample.pdf",
        page_number=page,
        paragraph_index=paragraph,
        content=content,
        score=score,
    )


def test_rrf_promotes_overlap_over_single_list_top1() -> None:
    """A chunk ranked #2 in both lists should outrank a #1 hit from only one list."""
    doc_id = uuid.uuid4()
    only_vector_top = uuid.uuid4()
    overlap_chunk = uuid.uuid4()
    only_keyword_top = uuid.uuid4()

    vector_results = [
        _make_chunk(only_vector_top, doc_id, content="vector only top", score=0.95),
        _make_chunk(overlap_chunk, doc_id, content="both lists", score=0.80),
    ]
    keyword_results = [
        _make_chunk(only_keyword_top, doc_id, content="keyword only top", score=0.90),
        _make_chunk(overlap_chunk, doc_id, content="both lists", score=0.70),
    ]

    results = compute_rrf_scores(vector_results, keyword_results, top_k=3)

    assert results[0].chunk_id == overlap_chunk
    assert results[0].rrf_score == pytest.approx(1.0 / 62 + 1.0 / 62)
    assert results[0].vector_rank == 2
    assert results[0].keyword_rank == 2


def test_rrf_exact_scores_and_top_k() -> None:
    """Verify exact RRF scores, rank metadata, and top_k truncation."""
    doc_id = uuid.uuid4()
    c1, c2, c3 = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()

    vector_results = [
        _make_chunk(c1, doc_id, content="first vector"),
        _make_chunk(c2, doc_id, content="second vector"),
    ]
    keyword_results = [
        _make_chunk(c2, doc_id, content="first keyword"),
        _make_chunk(c3, doc_id, content="second keyword"),
    ]

    results = compute_rrf_scores(vector_results, keyword_results, top_k=2, rrf_k=60)

    assert len(results) == 2
    assert results[0].chunk_id == c2
    assert results[0].rrf_score == pytest.approx(1.0 / 62 + 1.0 / 61)
    assert results[0].vector_rank == 2
    assert results[0].keyword_rank == 1

    assert results[1].chunk_id == c1
    assert results[1].rrf_score == pytest.approx(1.0 / 61)
    assert results[1].vector_rank == 1
    assert results[1].keyword_rank is None


def test_rrf_empty_and_zero_top_k_edge_cases() -> None:
    """Empty inputs, one-sided inputs, and non-positive top_k behave cleanly."""
    assert compute_rrf_scores([], [], top_k=5) == []

    doc_id = uuid.uuid4()
    c1 = uuid.uuid4()
    c2 = uuid.uuid4()
    keyword_only = [
        _make_chunk(c1, doc_id, content="kw1"),
        _make_chunk(c2, doc_id, content="kw2"),
    ]

    one_sided = compute_rrf_scores([], keyword_only, top_k=5)
    assert [r.chunk_id for r in one_sided] == [c1, c2]
    assert one_sided[0].vector_rank is None
    assert one_sided[0].keyword_rank == 1

    assert compute_rrf_scores(keyword_only, keyword_only, top_k=0) == []
