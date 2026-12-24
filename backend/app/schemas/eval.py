import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict


class EvalRunResponse(BaseModel):
    """Latest retrieval evaluation run metrics."""

    id: uuid.UUID
    run_name: str
    recall_at_5: float
    mrr: float
    total_cases: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)
