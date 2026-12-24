from pathlib import Path

from app.services.pdf_parser import parse_pdf, split_page_into_paragraphs

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_split_page_normalizes_whitespace_and_skips_empty() -> None:
    """Messy line endings and blank blocks collapse cleanly into paragraphs."""
    assert split_page_into_paragraphs("   \r\n\n  \t  ") == []

    raw = "First   line\r\nwraps here.\r\n\r\n\r\nSecond\t\tparagraph."
    result = split_page_into_paragraphs(raw, max_chars=200)
    assert result == [
        "First line wraps here.",
        "Second paragraph.",
    ]


def test_split_page_caps_oversized_paragraphs() -> None:
    """Long paragraphs split at sentence/word boundaries within max_chars."""
    text = (
        "Sentence one is moderately long and clear. "
        "Sentence two adds extra detail for testing. "
        "Sentence three completes the paragraph cleanly."
    )
    chunks = split_page_into_paragraphs(text, max_chars=60)

    assert len(chunks) >= 3
    assert all(len(c) <= 60 for c in chunks)
    assert " ".join(chunks) == text


def test_parse_multipage_fixture_pdf() -> None:
    """Parsing a real multi-page PDF preserves 1-based pages and 0-based paragraphs."""
    pdf_bytes = (FIXTURES_DIR / "hybrid_search_architecture.pdf").read_bytes()
    parsed = parse_pdf(pdf_bytes)

    assert parsed.page_count == 4
    assert len(parsed.chunks) == 4
    assert [c.page_number for c in parsed.chunks] == [1, 2, 3, 4]
    assert all(c.paragraph_index == 0 for c in parsed.chunks)
    assert "Reciprocal Rank Fusion" in parsed.chunks[3].content
