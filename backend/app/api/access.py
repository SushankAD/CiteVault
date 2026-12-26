import os
from secrets import compare_digest
from typing import Annotated

from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.db.session import get_db

bearer = HTTPBearer(auto_error=False)


def is_owner(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> bool:
    if credentials is None:
        return False
    if not settings.owner_key or not compare_digest(
        credentials.credentials.encode(), settings.owner_key.encode()
    ):
        raise HTTPException(
            401, "Invalid owner key.", headers={"WWW-Authenticate": "Bearer"}
        )
    return True


def require_owner(owner: Annotated[bool, Depends(is_owner)]) -> None:
    if not owner:
        raise HTTPException(
            401, "Owner sign-in required.", headers={"WWW-Authenticate": "Bearer"}
        )


def require_library_access(owner: Annotated[bool, Depends(is_owner)]) -> None:
    if not settings.public_demo:
        require_owner(owner)


def limit_queries(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    owner: Annotated[bool, Depends(is_owner)],
) -> None:
    if owner:
        return
    address = request.client.host if request.client else "unknown"
    if os.getenv("VERCEL"):
        address = (
            request.headers.get("x-vercel-forwarded-for", address).split(",")[0].strip()
        )
    # One atomic counter per visitor, plus a shared cap on paid model calls.
    buckets = [(f"visitor:{address}", 10)]
    if request.url.path.endswith("/ask"):
        buckets.append(("public-qa", 60))
    minute = db.scalar(text("SELECT floor(extract(epoch FROM now()) / 60)::bigint"))
    db.execute(
        text("DELETE FROM request_limits WHERE minute_bucket < :minute"),
        {"minute": minute},
    )
    for bucket, limit in buckets:
        count = db.scalar(
            text("""
                INSERT INTO request_limits (bucket, minute_bucket, requests)
                VALUES (:bucket, :minute, 1)
                ON CONFLICT (bucket, minute_bucket) DO UPDATE
                SET requests = request_limits.requests + 1
                WHERE request_limits.requests < :limit
                RETURNING requests
            """),
            {"bucket": bucket, "minute": minute, "limit": limit},
        )
        if count is None:
            db.rollback()
            raise HTTPException(
                429,
                "Demo limit reached. Try again in a minute.",
                headers={"Retry-After": "60"},
            )
    db.commit()
