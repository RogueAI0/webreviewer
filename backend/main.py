from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from core.config import settings
from core.database import engine, Base, AsyncSessionLocal
from routers import auth, keywords, findings, dashboard, assets, tor
from seed import seed_admin
import structlog

log = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    log.info("database_ready")
    async with AsyncSessionLocal() as db:
        await seed_admin(db)
    yield
    await engine.dispose()


app = FastAPI(
    title="WebReviewer — Dark Web Monitor",
    description="Compliance-focused OSINT monitoring platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(keywords.router)
app.include_router(findings.router)
app.include_router(dashboard.router)
app.include_router(assets.router)
app.include_router(tor.router)


@app.get("/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}
