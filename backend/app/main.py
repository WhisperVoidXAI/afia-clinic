import logging
import time
import uuid
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from . import __version__
from .config import get_settings
from .db import Base, SessionLocal, engine
from .routers import appointments, auth, billing, dashboard, patients, visits
from .seed import seed

log = logging.getLogger("afia")


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    if get_settings().seed_demo_data:
        with SessionLocal() as db:
            if seed(db):
                log.info("Seeded demo clinic")
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Afia Clinic API",
        version=__version__,
        description="Clinic management API: patients, scheduling with conflict detection, SOAP visit notes, "
        "prescriptions with interaction checks, labs, billing, analytics and an AI visit assistant.",
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def request_context(request: Request, call_next):
        request_id = request.headers.get("x-request-id", uuid.uuid4().hex[:12])
        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception:
            log.exception("Unhandled error on %s %s [%s]", request.method, request.url.path, request_id)
            response = JSONResponse({"detail": "Internal server error", "request_id": request_id}, status_code=500)
        response.headers["x-request-id"] = request_id
        response.headers["x-response-time-ms"] = f"{(time.perf_counter() - start) * 1000:.1f}"
        return response

    for router in (auth.router, patients.router, appointments.router, visits.router, billing.router, dashboard.router):
        app.include_router(router)

    @app.get("/api/health", tags=["meta"])
    def health() -> dict:
        return {"status": "ok", "version": __version__}

    return app


app = create_app()
