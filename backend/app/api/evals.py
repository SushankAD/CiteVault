from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.models import EvalRun
from app.db.session import get_db
from app.schemas.eval import EvalRunResponse

router = APIRouter(prefix="/api/evals", tags=["evals"])


@router.get("/latest", response_model=EvalRunResponse | None)
def get_latest_eval(
    db: Annotated[Session, Depends(get_db)],
) -> EvalRunResponse | None:
    """Return the most recent retrieval evaluation run, or null if none exist."""
    if db.info.get("visitor_id"):
        return None
    latest = db.scalar(select(EvalRun).order_by(EvalRun.created_at.desc()).limit(1))
    if latest is None:
        return None
    return EvalRunResponse.model_validate(latest)
