from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from openai import OpenAIError
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas.qa import AskRequest, AskResponse
from app.services.qa import LLMNotConfiguredError, answer_question

router = APIRouter(prefix="/api", tags=["qa"])


@router.post("/ask", response_model=AskResponse)
def ask_question(
    payload: AskRequest,
    db: Annotated[Session, Depends(get_db)],
) -> AskResponse:
    """Answer a question using hybrid search and grounded inline citations."""
    try:
        return answer_question(
            db,
            question=payload.question,
            top_k=payload.top_k,
            document_id=payload.document_id,
        )
    except LLMNotConfiguredError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except OpenAIError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"LLM provider error: {exc}",
        ) from exc
