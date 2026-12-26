from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.access import is_owner, limit_queries
from app.db.session import get_db
from app.schemas.search import SearchRequest, SearchResponse, SearchResultItem
from app.services.search import hybrid_search_rrf

router = APIRouter(prefix="/api", tags=["search"])


@router.post(
    "/search", dependencies=[Depends(limit_queries)], response_model=SearchResponse
)
def search_documents(
    payload: SearchRequest,
    db: Annotated[Session, Depends(get_db)],
    owner: Annotated[bool, Depends(is_owner)],
) -> SearchResponse:
    """Run hybrid semantic + keyword search merged via Reciprocal Rank Fusion."""
    results = hybrid_search_rrf(
        db,
        query_text=payload.query,
        top_k=payload.top_k,
        document_id=payload.document_id,
        public_only=not owner,
    )
    return SearchResponse(
        query=payload.query,
        results=[SearchResultItem.model_validate(item) for item in results],
    )
