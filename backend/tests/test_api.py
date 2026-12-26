import uuid
from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from openai import OpenAIError

from app.api import qa as qa_api
from app.api import search as search_api
from app.api.access import is_owner, limit_queries
from app.config import settings
from app.db.session import get_db
from app.main import app
from app.services.qa import LLMNotConfiguredError
from app.services.search import SearchResult


class _DummySession:
    """Minimal session stub so FastAPI tests run without a live database."""

    def __init__(self):
        self.info = {}

    def scalar(self, statement):
        return None

    def rollback(self) -> None:
        pass


def _override_get_db() -> Generator[_DummySession, None, None]:
    yield _DummySession()


@pytest.fixture
def client() -> Generator[TestClient, None, None]:
    app.dependency_overrides[get_db] = _override_get_db
    app.dependency_overrides[is_owner] = lambda: True
    app.dependency_overrides[limit_queries] = lambda: None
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
        lambda db, query_text, top_k=5, document_id=None, public_only=False: [
            fake_result
        ],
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
    def _raise_not_configured(
        db, question: str, top_k: int = 5, document_id=None, public_only=False
    ):
        raise LLMNotConfiguredError("LLM_API_KEY is not configured.")

    monkeypatch.setattr(qa_api, "answer_question", _raise_not_configured)

    response = client.post("/api/ask", json={"question": "What is RRF?"})
    assert response.status_code == 503
    assert "LLM_API_KEY" in response.json()["detail"]


def test_ask_returns_502_on_llm_provider_error(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    def _raise_provider_error(
        db, question: str, top_k: int = 5, document_id=None, public_only=False
    ):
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


def test_anonymous_writes_and_bad_credentials_are_rejected(client, monkeypatch):
    app.dependency_overrides.pop(is_owner)
    monkeypatch.setattr(settings, "owner_key", "test-owner-key")
    doc_id = uuid.uuid4()
    assert client.delete(f"/api/documents/{doc_id}").status_code == 401
    for path in ["upload", f"upload/{doc_id}/0"]:
        response = client.post(
            f"/api/documents/{path}", files={"file": ("a.pdf", b"pdf")}
        )
        assert response.status_code == 401
    assert (
        client.post(
            "/api/owner", headers={"Authorization": "Bearer invalid"}
        ).status_code
        == 401
    )
    response = client.post(
        "/api/owner", headers={"Authorization": "Bearer test-owner-key"}
    )
    assert response.status_code == 204
    assert "no-store" in response.headers["Cache-Control"]


def test_guest_cannot_read_private_page(client, monkeypatch):
    app.dependency_overrides.pop(is_owner)
    monkeypatch.setattr(settings, "public_demo", True)
    monkeypatch.setattr(_DummySession, "scalar", lambda *_: None)
    response = client.get(f"/api/documents/{uuid.uuid4()}/pages/1")
    assert response.status_code == 404


def test_guest_queries_use_public_documents_only(client, monkeypatch):
    app.dependency_overrides.pop(is_owner)
    monkeypatch.setattr(settings, "public_demo", True)

    def search(*args, public_only, **kwargs):
        assert public_only
        return []

    monkeypatch.setattr(search_api, "hybrid_search_rrf", search)
    monkeypatch.setattr("app.services.qa.hybrid_search_rrf", search)
    assert client.post("/api/search", json={"query": "RRF"}).status_code == 200
    response = client.post("/api/ask", json={"question": "What is RRF?"})
    assert response.json()["citations"] == []


def test_private_library_requires_owner_and_hides_api_docs(client, monkeypatch):
    app.dependency_overrides.pop(is_owner)
    monkeypatch.setattr(settings, "public_demo", False)
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert client.get(path).status_code == 404
    for path in ("/api/documents", "/api/evals/latest"):
        assert client.get(path).status_code == 401
    assert client.post("/api/search", json={"query": "RRF"}).status_code == 401
    assert client.post("/api/ask", json={"question": "RRF?"}).status_code == 401


def test_visitor_demo_requires_a_session_and_scopes_search(client, monkeypatch):
    app.dependency_overrides.pop(is_owner)
    monkeypatch.setattr(settings, "visitor_demo", True)
    monkeypatch.setattr(settings, "public_demo", True)
    assert client.get("/api/documents").status_code == 401
    assert (
        client.get("/api/documents", headers={"X-Demo-Session": "bad"}).status_code
        == 401
    )
    visitor = uuid.uuid4()

    def search(db, **kwargs):
        assert db.info["visitor_id"] == visitor
        return []

    monkeypatch.setattr(search_api, "hybrid_search_rrf", search)
    headers = {"X-Demo-Session": str(visitor)}
    assert (
        client.post("/api/search", json={"query": "RRF"}, headers=headers).status_code
        == 200
    )
    assert client.get("/api/evals/latest", headers=headers).json() is None
    assert client.post("/api/owner", headers=headers).status_code == 401
