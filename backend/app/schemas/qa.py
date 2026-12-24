import uuid

from pydantic import BaseModel, Field, field_validator


class AskRequest(BaseModel):
    """Request payload for grounded document Q&A."""

    question: str = Field(..., min_length=1, max_length=1000)
    top_k: int = Field(default=5, ge=1, le=10)
    document_id: uuid.UUID | None = None

    @field_validator("question")
    @classmethod
    def strip_and_require_non_empty(cls, value: str) -> str:
        """Trim surrounding whitespace and reject blank-only questions."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("question must not be blank")
        return cleaned


class Citation(BaseModel):
    """A single retrieved source chunk referenced as [index] in the answer."""

    index: int
    chunk_id: uuid.UUID
    document_id: uuid.UUID
    filename: str
    page_number: int
    paragraph_index: int
    content: str
    rrf_score: float
    similarity: float | None = None
    vector_rank: int | None = None
    keyword_rank: int | None = None


class AskResponse(BaseModel):
    """Grounded Q&A response with inline-indexed source citations."""

    question: str
    answer: str
    citations: list[Citation]
    model: str | None = None
    latency_ms: int | None = None
