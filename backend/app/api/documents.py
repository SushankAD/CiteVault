import uuid
from pathlib import Path
from typing import Annotated

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Response,
    UploadFile,
    status,
)
from pypdf.errors import PdfReadError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.models import Chunk, Document
from app.db.session import get_db
from app.schemas.document import (
    DocumentListItem,
    DocumentPageResponse,
    DocumentUploadResponse,
    PageParagraph,
)
from app.services.embeddings import embed_texts
from app.services.pdf_parser import parse_pdf

router = APIRouter(prefix="/api/documents", tags=["documents"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB


@router.get("", response_model=list[DocumentListItem])
def list_documents(
    db: Annotated[Session, Depends(get_db)],
) -> list[DocumentListItem]:
    """List uploaded documents with chunk counts ordered newest-first."""
    stmt = (
        select(
            Document.id,
            Document.filename,
            Document.page_count,
            Document.created_at,
            func.count(Chunk.id).label("chunk_count"),
        )
        .outerjoin(Chunk, Chunk.document_id == Document.id)
        .group_by(Document.id)
        .order_by(Document.created_at.desc())
    )
    rows = db.execute(stmt).all()
    return [
        DocumentListItem(
            id=row.id,
            filename=row.filename,
            page_count=row.page_count,
            chunk_count=int(row.chunk_count),
            created_at=row.created_at,
        )
        for row in rows
    ]


@router.get(
    "/{document_id}/pages/{page_number}",
    response_model=DocumentPageResponse,
)
def get_document_page(
    document_id: uuid.UUID,
    page_number: int,
    db: Annotated[Session, Depends(get_db)],
) -> DocumentPageResponse:
    """Return all ordered paragraphs for a specific PDF page."""
    document = db.get(Document, document_id)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    if page_number < 1 or page_number > document.page_count:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Page number out of range.",
        )

    chunks = db.scalars(
        select(Chunk)
        .where(Chunk.document_id == document_id, Chunk.page_number == page_number)
        .order_by(Chunk.paragraph_index.asc())
    ).all()

    return DocumentPageResponse(
        document_id=document.id,
        filename=document.filename,
        page_number=page_number,
        page_count=document.page_count,
        paragraphs=[
            PageParagraph(paragraph_index=c.paragraph_index, content=c.content)
            for c in chunks
        ],
    )


@router.delete("/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    document_id: uuid.UUID,
    db: Annotated[Session, Depends(get_db)],
) -> Response:
    """Delete a document and cascade-delete all its chunks."""
    document = db.get(Document, document_id)
    if document is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    db.delete(document)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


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
