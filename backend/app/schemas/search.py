import uuid

from pydantic import BaseModel, ConfigDict, Field, field_validator


class SearchRequest(BaseModel):
    """Request payload for hybrid document chunk search."""

    query: str = Field(..., min_length=1, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=20)
    document_id: uuid.UUID | None = None

    @field_validator("query")
    @classmethod
    def strip_and_require_non_empty(cls, value: str) -> str:
        """Trim surrounding whitespace and reject blank-only queries."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("query must not be blank")
        return cleaned


class SearchResultItem(BaseModel):
    """Single ranked chunk returned by hybrid RRF search."""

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

    model_config = ConfigDict(from_attributes=True)


class SearchResponse(BaseModel):
    """Response payload containing ranked hybrid search results."""

    query: str
    results: list[SearchResultItem]
