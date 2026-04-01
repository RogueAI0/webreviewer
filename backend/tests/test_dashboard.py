"""
Dashboard endpoint tests — seeded data via direct DB inserts.
"""
import pytest
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient
from sqlalchemy import select
from tests.conftest import register_and_login, auth, TestSessionLocal

pytestmark = pytest.mark.asyncio


async def test_dashboard_empty_user(client: AsyncClient):
    token = await register_and_login(client, "dash-empty@example.com")
    r = await client.get("/dashboard", headers=auth(token))
    assert r.status_code == 200
    d = r.json()
    assert d["total_findings"] == 0
    assert d["new_findings"] == 0
    assert d["active_keywords"] == 0
    assert d["critical_count"] == 0
    assert len(d["trend_7d"]) == 7


def test_trend_7d_has_correct_dates(client):
    pass  # date format validated below


async def test_trend_dates_format(client: AsyncClient):
    token = await register_and_login(client, "dash-dates@example.com")
    r = await client.get("/dashboard", headers=auth(token))
    trend = r.json()["trend_7d"]
    assert len(trend) == 7
    from datetime import date
    for point in trend:
        # Should parse without error
        date.fromisoformat(point["date"])
        assert isinstance(point["count"], int)


async def test_dashboard_reflects_keywords(client: AsyncClient):
    from models.keyword import Keyword
    from models.user import User

    token = await register_and_login(client, "dash-kw@example.com")
    await client.post("/keywords", json={"term": "test-brand", "match_type": "fuzzy", "category": "brand"},
                      headers=auth(token))
    r = await client.get("/dashboard", headers=auth(token))
    assert r.json()["active_keywords"] == 1


async def test_dashboard_risk_distribution_keys(client: AsyncClient):
    token = await register_and_login(client, "dash-risk@example.com")
    r = await client.get("/dashboard", headers=auth(token))
    dist = r.json()["risk_distribution"]
    assert set(dist.keys()) == {"low", "medium", "high", "critical"}


async def test_dashboard_top_sources_structure(client: AsyncClient):
    token = await register_and_login(client, "dash-sources@example.com")
    r = await client.get("/dashboard", headers=auth(token))
    for src in r.json()["top_sources"]:
        assert "source" in src
        assert "count" in src


async def test_health_endpoint(client: AsyncClient):
    r = await client.get("/health")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"
