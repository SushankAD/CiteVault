import uuid
from dataclasses import dataclass

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Chunk, Document
from app.services.embeddings import embed_query

DEFAULT_RRF_K = 60


@dataclass(frozen=True)
class RankedChunk:
    """Single-retriever candidate chunk with its raw similarity or rank score."""

    chunk_id: uuid.UUID
    document_id: uuid.UUID
    filename: str
    page_number: int
    paragraph_index: int
    content: str
    score: float


@dataclass(frozen=True)
class SearchResult:
    """Fused hybrid-search result with Reciprocal Rank Fusion score."""

    chunk_id: uuid.UUID
    document_id: uuid.UUID
    filename: str
    page_number: int
    paragraph_index: int
    content: str
    rrf_score: float
    vector_rank: int | None = None
    keyword_rank: int | None = None
    similarity: float | None = None


def vector_search(
    db: Session,
    query_embedding: list[float],
    top_k: int = 5,
    document_id: uuid.UUID | None = None,
    public_only: bool = False,
) -> list[RankedChunk]:
    """Retrieve top_k chunks ordered by pgvector cosine similarity."""
    if top_k <= 0 or not query_embedding:
        return []

    distance = Chunk.embedding.cosine_distance(query_embedding).label("distance")
    stmt = (
        select(
            Chunk.id,
            Chunk.document_id,
            Document.filename,
            Chunk.page_number,
            Chunk.paragraph_index,
            Chunk.content,
            distance,
        )
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.embedding.is_not(None))
    )
    if public_only:
        stmt = stmt.where(Document.is_public.is_(True))
    if document_id is not None:
        stmt = stmt.where(Chunk.document_id == document_id)
    stmt = stmt.order_by(distance.asc()).limit(top_k)

    rows = db.execute(stmt).all()
    return [
        RankedChunk(
            chunk_id=row.id,
            document_id=row.document_id,
            filename=row.filename,
            page_number=row.page_number,
            paragraph_index=row.paragraph_index,
            content=row.content,
            score=float(1.0 - row.distance),
        )
        for row in rows
    ]


def keyword_search(
    db: Session,
    query_text: str,
    top_k: int = 5,
    document_id: uuid.UUID | None = None,
    public_only: bool = False,
) -> list[RankedChunk]:
    """Retrieve top_k chunks matching PostgreSQL full-text search ranked by ts_rank."""
    cleaned_query = query_text.strip()
    if top_k <= 0 or not cleaned_query:
        return []

    ts_query = func.websearch_to_tsquery("english", cleaned_query)
    rank = func.ts_rank(Chunk.search_tsv, ts_query).label("rank")
    stmt = (
        select(
            Chunk.id,
            Chunk.document_id,
            Document.filename,
            Chunk.page_number,
            Chunk.paragraph_index,
            Chunk.content,
            rank,
        )
        .join(Document, Chunk.document_id == Document.id)
        .where(Chunk.search_tsv.is_not(None))
        .where(Chunk.search_tsv.op("@@")(ts_query))
    )
    if public_only:
        stmt = stmt.where(Document.is_public.is_(True))
    if document_id is not None:
        stmt = stmt.where(Chunk.document_id == document_id)
    stmt = stmt.order_by(
        rank.desc(), Chunk.page_number.asc(), Chunk.paragraph_index.asc()
    ).limit(top_k)

    rows = db.execute(stmt).all()
    return [
        RankedChunk(
            chunk_id=row.id,
            document_id=row.document_id,
            filename=row.filename,
            page_number=row.page_number,
            paragraph_index=row.paragraph_index,
            content=row.content,
            score=float(row.rank),
        )
        for row in rows
    ]


def compute_rrf_scores(
    vector_results: list[RankedChunk],
    keyword_results: list[RankedChunk],
    top_k: int = 5,
    rrf_k: int = DEFAULT_RRF_K,
) -> list[SearchResult]:
    """Merge vector and keyword ranked lists using Reciprocal Rank Fusion (RRF)."""
    if top_k <= 0:
        return []

    candidates: dict[uuid.UUID, RankedChunk] = {}
    rrf_scores: dict[uuid.UUID, float] = {}
    vector_ranks: dict[uuid.UUID, int] = {}
    keyword_ranks: dict[uuid.UUID, int] = {}
    vector_similarities: dict[uuid.UUID, float] = {}

    for rank, item in enumerate(vector_results, start=1):
        candidates[item.chunk_id] = item
        vector_ranks[item.chunk_id] = rank
        vector_similarities[item.chunk_id] = item.score
        rrf_scores[item.chunk_id] = rrf_scores.get(item.chunk_id, 0.0) + 1.0 / (
            rrf_k + rank
        )

    for rank, item in enumerate(keyword_results, start=1):
        candidates.setdefault(item.chunk_id, item)
        keyword_ranks[item.chunk_id] = rank
        rrf_scores[item.chunk_id] = rrf_scores.get(item.chunk_id, 0.0) + 1.0 / (
            rrf_k + rank
        )

    sorted_ids = sorted(
        rrf_scores.keys(),
        key=lambda cid: (
            -rrf_scores[cid],
            vector_ranks.get(cid, 10**9),
            keyword_ranks.get(cid, 10**9),
            str(cid),
        ),
    )

    return [
        SearchResult(
            chunk_id=cid,
            document_id=candidates[cid].document_id,
            filename=candidates[cid].filename,
            page_number=candidates[cid].page_number,
            paragraph_index=candidates[cid].paragraph_index,
            content=candidates[cid].content,
            rrf_score=rrf_scores[cid],
            vector_rank=vector_ranks.get(cid),
            keyword_rank=keyword_ranks.get(cid),
            similarity=vector_similarities.get(cid),
        )
        for cid in sorted_ids[:top_k]
    ]


def hybrid_search_rrf(
    db: Session,
    query_text: str,
    top_k: int = 5,
    rrf_k: int = DEFAULT_RRF_K,
    document_id: uuid.UUID | None = None,
    public_only: bool = False,
) -> list[SearchResult]:
    """Run semantic vector search + full-text keyword search and fuse with RRF."""
    cleaned_query = query_text.strip()
    if top_k <= 0 or not cleaned_query:
        return []

    candidate_k = max(top_k * 3, 20)
    query_embedding = embed_query(cleaned_query)

    vector_results = vector_search(
        db,
        query_embedding,
        top_k=candidate_k,
        document_id=document_id,
        public_only=public_only,
    )
    keyword_results = keyword_search(
        db,
        cleaned_query,
        top_k=candidate_k,
        document_id=document_id,
        public_only=public_only,
    )

    return compute_rrf_scores(
        vector_results=vector_results,
        keyword_results=keyword_results,
        top_k=top_k,
        rrf_k=rrf_k,
    )
