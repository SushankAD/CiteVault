import io
import re
from dataclasses import dataclass

from pypdf import PdfReader

DEFAULT_MAX_CHARS = 1200


@dataclass(frozen=True)
class ParsedChunk:
    """A single extracted paragraph chunk with source coordinates."""

    page_number: int
    paragraph_index: int
    content: str


@dataclass(frozen=True)
class ParsedPdf:
    """Extracted page count and ordered paragraph chunks from a PDF."""

    page_count: int
    chunks: list[ParsedChunk]


def _normalize_whitespace(text: str) -> str:
    """Normalize line endings and collapse excessive blank lines."""
    normalized = text.replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.strip() for line in normalized.split("\n")]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def _split_oversized_block(text: str, max_chars: int) -> list[str]:
    """Split a long paragraph into <= max_chars segments at sentence or word bounds."""
    if len(text) <= max_chars:
        return [text]

    sentences = re.split(r"(?<=[.!?])\s+", text)
    segments: list[str] = []
    current = ""

    for sentence in sentences:
        if not sentence:
            continue
        if len(sentence) > max_chars:
            if current:
                segments.append(current)
                current = ""
            segments.extend(_split_by_words(sentence, max_chars))
            continue

        candidate = f"{current} {sentence}".strip() if current else sentence
        if len(candidate) <= max_chars:
            current = candidate
        else:
            segments.append(current)
            current = sentence

    if current:
        segments.append(current)

    return segments


def _split_by_words(text: str, max_chars: int) -> list[str]:
    """Fallback splitter when a single sentence exceeds max_chars."""
    words = text.split()
    segments: list[str] = []
    current = ""

    for word in words:
        if len(word) > max_chars:
            if current:
                segments.append(current)
                current = ""
            for start in range(0, len(word), max_chars):
                segments.append(word[start : start + max_chars])
            continue

        candidate = f"{current} {word}".strip() if current else word
        if len(candidate) <= max_chars:
            current = candidate
        else:
            segments.append(current)
            current = word

    if current:
        segments.append(current)

    return segments


def split_page_into_paragraphs(
    raw_text: str, max_chars: int = DEFAULT_MAX_CHARS
) -> list[str]:
    """Clean raw page text and split it into bounded paragraph strings."""
    cleaned = _normalize_whitespace(raw_text)
    if not cleaned:
        return []

    paragraphs: list[str] = []
    for block in cleaned.split("\n\n"):
        compact = re.sub(r"\s+", " ", block).strip()
        if not compact:
            continue
        paragraphs.extend(_split_oversized_block(compact, max_chars))

    return paragraphs


def parse_pdf(pdf_bytes: bytes, max_chars: int = DEFAULT_MAX_CHARS) -> ParsedPdf:
    """Extract page-by-page paragraph chunks from raw PDF bytes."""
    reader = PdfReader(io.BytesIO(pdf_bytes))
    chunks: list[ParsedChunk] = []

    for page_number, page in enumerate(reader.pages, start=1):
        raw_text = page.extract_text() or ""
        paragraphs = split_page_into_paragraphs(raw_text, max_chars=max_chars)
        for paragraph_index, content in enumerate(paragraphs):
            chunks.append(
                ParsedChunk(
                    page_number=page_number,
                    paragraph_index=paragraph_index,
                    content=content,
                )
            )

    return ParsedPdf(page_count=len(reader.pages), chunks=chunks)
