from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from core.config import settings
from core.database import engine, Base, AsyncSessionLocal
from routers import auth, keywords, findings, dashboard, assets, tor, spider
from seed import seed_admin
import structlog

log = structlog.get_logger()


async def _migrate(conn):
    """Add new columns to existing tables without full Alembic migrations."""
    from sqlalchemy import text
    is_sqlite = str(engine.url).startswith("sqlite")
    migrations = [
        # crawl_jobs — pagination depth flag (added in previous session)
        ("crawl_jobs",    "pagination_same_depth",   "BOOLEAN DEFAULT TRUE"),
        # crawled_pages — snippet storage + sentiment
        ("crawled_pages", "matched_snippets",         "TEXT"),
        ("crawled_pages", "sentiment_score",           "FLOAT"),
        ("crawled_pages", "sentiment_label",           "VARCHAR(20)"),
        # findings — sentiment + correction flag
        ("findings",      "sentiment_score",           "FLOAT"),
        ("findings",      "sentiment_label",           "VARCHAR(20)"),
        ("findings",      "sentiment_corrected",       "BOOLEAN DEFAULT FALSE"),
    ]
    for table, column, col_type in migrations:
        try:
            if is_sqlite:
                await conn.execute(text(
                    f"ALTER TABLE {table} ADD COLUMN {column} {col_type}"
                ))
            else:
                await conn.execute(text(
                    f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {column} {col_type}"
                ))
        except Exception:
            pass  # Column already exists — harmless


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
        await _migrate(conn)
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
app.include_router(spider.router)


@app.get("/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}
