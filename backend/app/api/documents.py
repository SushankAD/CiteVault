from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pypdf.errors import PdfReadError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Chunk, Document
from app.db.session import get_db
from app.schemas.document import DocumentListItem, DocumentUploadResponse
from app.services.embeddings import embed_texts
from app.services.pdf_parser import parse_pdf

router = APIRouter(prefix="/api/documents", tags=["documents"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


@router.get("", response_model=list[DocumentListItem])
def list_documents(
    db: Annotated[Session, Depends(get_db)],
) -> list[DocumentListItem]:
    """List uploaded documents ordered newest-first."""
    docs = db.scalars(select(Document).order_by(Document.created_at.desc())).all()
    return [DocumentListItem.model_validate(doc) for doc in docs]


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document(
    file: Annotated[UploadFile, File(...)],
    db: Annotated[Session, Depends(get_db)],
) -> DocumentUploadResponse:
    """Parse an uploaded PDF into paragraph chunks and store them in PostgreSQL."""
    raw_filename = file.filename or ""
    filename = Path(raw_filename).name
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only .pdf files are supported.",
        )

    pdf_bytes = await file.read()
    if not pdf_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty.",
        )
    if len(pdf_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File exceeds the 20 MB upload limit.",
        )

    try:
        parsed = parse_pdf(pdf_bytes)
    except (PdfReadError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not parse PDF. The file may be corrupted or invalid.",
        ) from exc

    if not parsed.chunks:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="No extractable text found in PDF.",
        )

    embeddings = embed_texts([chunk.content for chunk in parsed.chunks])

    document = Document(filename=filename, page_count=parsed.page_count)
    try:
        db.add(document)
        db.flush()

        chunk_rows = [
            Chunk(
                document_id=document.id,
                page_number=chunk.page_number,
                paragraph_index=chunk.paragraph_index,
                content=chunk.content,
                embedding=embedding,
                search_tsv=func.to_tsvector("english", chunk.content),
            )
            for chunk, embedding in zip(parsed.chunks, embeddings, strict=True)
        ]
        db.add_all(chunk_rows)
        db.commit()
        db.refresh(document)
    except Exception:
        db.rollback()
        raise

    return DocumentUploadResponse(
        id=document.id,
        filename=document.filename,
        page_count=document.page_count,
        chunk_count=len(chunk_rows),
        created_at=document.created_at,
    )
