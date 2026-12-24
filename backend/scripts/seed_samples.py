"""Idempotent script to pre-load 2 sample PDFs into PostgreSQL."""

from pathlib import Path

from sqlalchemy import func, select

from app.db.models import Chunk, Document
from app.db.session import SessionLocal
from app.services.embeddings import embed_texts
from app.services.pdf_parser import parse_pdf

BACKEND_DIR = Path(__file__).resolve().parent.parent
FIXTURES_DIR = BACKEND_DIR / "tests" / "fixtures"
SAMPLE_FILES = [
    "fastapi_postgres_handbook.pdf",
    "hybrid_search_architecture.pdf",
]


def seed_samples() -> None:
    """Insert sample PDFs into the database if not already present."""
    with SessionLocal() as db:
        for filename in SAMPLE_FILES:
            existing = db.scalar(
                select(Document.id).where(Document.filename == filename)
            )
            if existing is not None:
                print(f"Skipping {filename} (already seeded).")
                continue

            pdf_path = FIXTURES_DIR / filename
            parsed = parse_pdf(pdf_path.read_bytes())
            embeddings = embed_texts([c.content for c in parsed.chunks])

            doc = Document(filename=filename, page_count=parsed.page_count)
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
                    for chunk, embedding in zip(
                        parsed.chunks, embeddings, strict=True
                    )
                ]
            )
            db.commit()
            print(
                f"Seeded {filename} ({parsed.page_count} pages, "
                f"{len(parsed.chunks)} chunks)."
            )


if __name__ == "__main__":
    seed_samples()
