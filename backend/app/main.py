import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text

from app import models  # noqa: F401  (register models on Base.metadata)
from app.controllers import task_controller, team_member_controller
from app.core.config import get_settings
from app.core.exceptions import InvalidReferenceError, NotFoundError
from app.db.migrations import run_migrations
from app.db.seed import seed_sample_data
from app.db.session import SessionLocal

logging.basicConfig(level=logging.INFO, format="%(levelname)s:     %(name)s - %(message)s")
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    run_migrations()
    if settings.seed_sample_data:
        with SessionLocal() as db:
            seed_sample_data(db)
    yield


app = FastAPI(title=settings.app_name, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(NotFoundError)
async def not_found_handler(_: Request, exc: NotFoundError) -> JSONResponse:
    return JSONResponse(status_code=status.HTTP_404_NOT_FOUND, content={"detail": str(exc)})


@app.exception_handler(InvalidReferenceError)
async def invalid_reference_handler(_: Request, exc: InvalidReferenceError) -> JSONResponse:
    # Same shape as FastAPI's request-validation errors so clients handle both uniformly.
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
        content={"detail": [{"type": "invalid_reference", "loc": ["body", exc.field], "msg": exc.message}]},
    )


app.include_router(task_controller.router)
app.include_router(team_member_controller.router)


@app.get("/api/health", tags=["Health"])
def health() -> dict[str, str]:
    with SessionLocal() as db:
        db.execute(text("SELECT 1"))
    return {"status": "ok", "database": "ok"}
