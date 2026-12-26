from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from openai import OpenAIError
from sqlalchemy.orm import Session

from app.api.access import is_owner, limit_queries
from app.db.session import get_db
from app.schemas.qa import AskRequest, AskResponse
from app.services.qa import LLMNotConfiguredError, answer_question

router = APIRouter(prefix="/api", tags=["qa"])


@router.post("/ask", dependencies=[Depends(limit_queries)], response_model=AskResponse)
def ask_question(
    payload: AskRequest,
    db: Annotated[Session, Depends(get_db)],
    owner: Annotated[bool, Depends(is_owner)],
) -> AskResponse:
    """Answer a question using hybrid search and grounded inline citations."""
    try:
        return answer_question(
            db,
            question=payload.question,
            top_k=payload.top_k,
            document_id=payload.document_id,
            public_only=not owner,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except OpenAIError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="LLM provider error. Please try again later.",
        ) from exc
