from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.documents import router as documents_router
from app.api.evals import router as evals_router
from app.api.qa import router as qa_router
from app.api.search import router as search_router
from app.config import settings

app = FastAPI(title="CiteVault API", version="0.1.0")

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


app.include_router(documents_router)
app.include_router(search_router)
app.include_router(qa_router)
app.include_router(evals_router)
