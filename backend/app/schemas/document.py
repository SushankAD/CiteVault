import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class DocumentUploadResponse(BaseModel):
    """Response returned after successfully ingesting a PDF document."""

    id: uuid.UUID
    filename: str
    page_count: int
    chunk_count: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class DocumentListItem(BaseModel):
    """Document summary returned by GET /api/documents."""

    id: uuid.UUID
    filename: str
    page_count: int
    chunk_count: int = 0
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class PageParagraph(BaseModel):
    """Single paragraph on a PDF page."""

    paragraph_index: int
    content: str


class DocumentPageResponse(BaseModel):
    """All extracted paragraphs for a single PDF page."""

    document_id: uuid.UUID
    filename: str
    page_number: int
    page_count: int
    paragraphs: list[PageParagraph]
