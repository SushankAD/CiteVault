import uuid
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from openai import OpenAIError

from app.api import qa as qa_api
from app.api import search as search_api
from app.db.session import get_db
from app.main import app
from app.services.qa import LLMNotConfiguredError
from app.services.search import SearchResult


class _DummySession:
    """Minimal session stub so FastAPI tests run without a live database."""

    def get(self, model, key):
        return None

    def rollback(self) -> None:
        pass


def _override_get_db() -> Generator[_DummySession, None, None]:
    yield _DummySession()


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    app.dependency_overrides[get_db] = _override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_upload_rejects_non_pdf_empty_and_corrupt_files(client: TestClient) -> None:
    non_pdf = client.post(
        "/api/documents/upload",
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert non_pdf.status_code == 400
    assert "Only .pdf" in non_pdf.json()["detail"]

    empty_pdf = client.post(
        "/api/documents/upload",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_pdf.status_code == 400

    corrupt_pdf = client.post(
        "/api/documents/upload",
        files={"file": ("broken.pdf", b"not-a-valid-pdf", "application/pdf")},
    )
    assert corrupt_pdf.status_code == 400


def test_search_endpoint_returns_rrf_results_and_validates_blank(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    fake_result = SearchResult(
        chunk_id=uuid.uuid4(),
        document_id=uuid.uuid4(),
        filename="handbook.pdf",
        page_number=2,
        paragraph_index=0,
        content="RRF merges semantic and keyword ranks.",
        rrf_score=0.03279,
        vector_rank=1,
        keyword_rank=1,
    )
    monkeypatch.setattr(
        search_api,
        "hybrid_search_rrf",
        lambda db, query_text, top_k=5, document_id=None: [fake_result],
    )

    ok_resp = client.post("/api/search", json={"query": "RRF", "top_k": 3})
    assert ok_resp.status_code == 200
    body = ok_resp.json()
    assert body["query"] == "RRF"
    assert len(body["results"]) == 1
    assert body["results"][0]["filename"] == "handbook.pdf"
    assert body["results"][0]["rrf_score"] == pytest.approx(0.03279)

    blank_resp = client.post("/api/search", json={"query": "   "})
    assert blank_resp.status_code == 422


def test_ask_returns_503_when_llm_not_configured(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def _raise_not_configured(db, question: str, top_k: int = 5, document_id=None):
        raise LLMNotConfiguredError("LLM_API_KEY is not configured.")

    monkeypatch.setattr(qa_api, "answer_question", _raise_not_configured)

    response = client.post("/api/ask", json={"question": "What is RRF?"})
    assert response.status_code == 503
    assert "LLM_API_KEY" in response.json()["detail"]


def test_ask_returns_502_on_llm_provider_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def _raise_provider_error(db, question: str, top_k: int = 5, document_id=None):
        raise OpenAIError("upstream timeout")

    monkeypatch.setattr(qa_api, "answer_question", _raise_provider_error)

    response = client.post("/api/ask", json={"question": "What is RRF?"})
    assert response.status_code == 502
    assert "LLM provider error" in response.json()["detail"]


def test_missing_document_page_and_delete_return_404(client: TestClient) -> None:
    missing_id = uuid.uuid4()
    page_resp = client.get(f"/api/documents/{missing_id}/pages/1")
    assert page_resp.status_code == 404

    del_resp = client.delete(f"/api/documents/{missing_id}")
    assert del_resp.status_code == 404
