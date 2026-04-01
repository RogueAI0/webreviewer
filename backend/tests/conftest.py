"""
Test harness — uses SQLite in-memory so no PostgreSQL or Redis is needed.
All external OSINT HTTP calls are patched with deterministic fake data.
"""
import pytest
import pytest_asyncio
from httpx import AsyncClient, ASGITransport
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine, async_sessionmaker
from unittest.mock import AsyncMock, patch

# ── point SQLAlchemy at in-memory SQLite before importing anything that
#    touches the real engine ──────────────────────────────────────────
TEST_DB_URL = "sqlite+aiosqlite:///:memory:"

import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

# Patch settings before app loads
from core import config as _cfg
_cfg.settings.DATABASE_URL = TEST_DB_URL
_cfg.settings.SECRET_KEY   = "test-secret-key-do-not-use-in-prod"

from core.database import Base
from main import app
from core.database import get_db

# ── create a fresh in-memory engine per test session ─────────────────
test_engine = create_async_engine(TEST_DB_URL, connect_args={"check_same_thread": False})
TestSessionLocal = async_sessionmaker(test_engine, expire_on_commit=False, class_=AsyncSession)


@pytest_asyncio.fixture(scope="session", autouse=True)
async def create_tables():
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)


@pytest_asyncio.fixture
async def db():
    async with TestSessionLocal() as session:
        yield session
        await session.rollback()


@pytest_asyncio.fixture
async def client(db):
    """HTTP test client that uses the in-memory DB session."""
    async def override_get_db():
        yield db

    app.dependency_overrides[get_db] = override_get_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as ac:
        yield ac
    app.dependency_overrides.clear()


# ── helpers ───────────────────────────────────────────────────────────

async def register_and_login(client: AsyncClient, email="test@example.com", password="Str0ng!Pass"):
    await client.post("/auth/register", json={
        "email": email, "password": password, "full_name": "Test User"
    })
    r = await client.post("/auth/login", json={"email": email, "password": password})
    return r.json()["access_token"]


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


# ── fake OSINT data returned by patched HTTP calls ────────────────────
FAKE_OSINT_RESULTS = [
    {
        "source": "intelx",
        "source_type": "darkweb_paste",
        "source_url": "https://intelx.io/fake",
        "title": "Leaked credentials dump",
        "snippet": "test@example.com:password123 acme-corp admin",
        "found_at": "2024-01-15T12:00:00+00:00",
        "extra": {"bucket": "darkweb"},
    }
]
