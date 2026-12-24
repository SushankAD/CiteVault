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
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
