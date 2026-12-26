from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.api.access import require_library_access, require_owner
from app.api.documents import router as documents_router
from app.api.evals import router as evals_router
from app.api.qa import router as qa_router
from app.api.search import router as search_router
from app.config import settings

app = FastAPI(
    title="CiteVault API",
    version="1.2.1",
    openapi_url="/openapi.json" if settings.enable_api_docs else None,
)


@app.middleware("http")
async def protect_private_responses(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-CiteVault-Version"] = app.version
    if request.url.path.startswith("/api/"):
        response.headers["Cache-Control"] = "private, no-store"
        response.headers.append("Vary", "Authorization")
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.post("/api/owner", dependencies=[Depends(require_owner)], status_code=204)
def owner_session() -> None:
    """Validate the owner key before the UI enables library management."""


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["health"])
def health_check() -> dict[str, str]:
    """Simple liveness endpoint."""
    return {"status": "ok"}


library_access = [Depends(require_library_access)]
app.include_router(documents_router, dependencies=library_access)
app.include_router(search_router, dependencies=library_access)
app.include_router(qa_router, dependencies=library_access)
app.include_router(evals_router, dependencies=library_access)
