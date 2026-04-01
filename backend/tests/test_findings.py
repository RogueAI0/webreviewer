"""
Findings tests — OSINT HTTP calls are fully mocked so no real API keys needed.
"""
import pytest
from datetime import datetime, timezone
from unittest.mock import patch, AsyncMock
from httpx import AsyncClient
from tests.conftest import register_and_login, auth, FAKE_OSINT_RESULTS

pytestmark = pytest.mark.asyncio

KW = {"term": "acme-corp", "match_type": "fuzzy", "category": "brand"}


async def _setup(client):
    token = await register_and_login(client, f"findings-{id(client)}@example.com")
    kw = (await client.post("/keywords", json=KW, headers=auth(token))).json()
    return token, kw


async def test_list_findings_empty(client: AsyncClient):
    token = await register_and_login(client, "find-empty@example.com")
    r = await client.get("/findings", headers=auth(token))
    assert r.status_code == 200
    assert r.json() == []


async def test_findings_stats_zeros(client: AsyncClient):
    token = await register_and_login(client, "find-stats@example.com")
    r = await client.get("/findings/stats", headers=auth(token))
    assert r.status_code == 200
    data = r.json()
    assert data["total"] == 0
    assert data["critical"] == 0


async def test_scan_triggers_background_task(client: AsyncClient):
    token, _ = await _setup(client)
    with patch("routers.findings.gather_all_sources", new_callable=AsyncMock) as mock_gather, \
         patch("routers.findings.dispatch_alerts", new_callable=AsyncMock):
        mock_gather.return_value = FAKE_OSINT_RESULTS
        r = await client.post("/findings/scan", headers=auth(token))
    # 202 Accepted — scan runs in background
    assert r.status_code == 202
    assert "Scan started" in r.json()["message"]


async def test_scan_no_active_keywords(client: AsyncClient):
    token = await register_and_login(client, "scan-nokw@example.com")
    r = await client.post("/findings/scan", headers=auth(token))
    assert r.status_code == 202
    assert "0 keywords" in r.json()["message"]


async def test_filter_by_risk_level(client: AsyncClient):
    """Filter returns only findings with the requested risk_level."""
    token = await register_and_login(client, "filt-risk@example.com")
    r = await client.get("/findings?risk_level=critical", headers=auth(token))
    assert r.status_code == 200
    for f in r.json():
        assert f["risk_level"] == "critical"


async def test_filter_by_status(client: AsyncClient):
    token = await register_and_login(client, "filt-status@example.com")
    r = await client.get("/findings?status=new", headers=auth(token))
    assert r.status_code == 200
    for f in r.json():
        assert f["status"] == "new"


async def test_update_finding_status(client: AsyncClient):
    """Seed a finding directly then update its status via the API."""
    from sqlalchemy import select
    from models.finding import Finding, RiskLevel, FindingStatus
    from models.keyword import Keyword
    from models.user import User
    from core.security import hash_password

    token = await register_and_login(client, "upd-status@example.com")

    # Get the user from the DB to grab their id
    from tests.conftest import TestSessionLocal
    async with TestSessionLocal() as session:
        user = (await session.execute(
            select(User).where(User.email == "upd-status@example.com")
        )).scalar_one()
        kw = Keyword(
            owner_id=user.id, term="test-term", match_type="exact",
            fuzzy_threshold=80, is_active=True, alert_on_match=False,
        )
        session.add(kw)
        await session.flush()

        finding = Finding(
            keyword_id=kw.id,
            owner_id=user.id,
            source="test",
            risk_level=RiskLevel.high,
            risk_score=70.0,
            match_confidence=100.0,
            status=FindingStatus.new,
            found_at=datetime.now(timezone.utc),
        )
        session.add(finding)
        await session.commit()
        fid = finding.id

    r = await client.patch(
        f"/findings/{fid}/status",
        json={"status": "resolved"},
        headers=auth(token),
    )
    assert r.status_code == 200
    assert r.json()["status"] == "resolved"


async def test_update_finding_status_not_found(client: AsyncClient):
    token = await register_and_login(client, "upd-notfound@example.com")
    r = await client.patch(
        "/findings/does-not-exist/status",
        json={"status": "resolved"},
        headers=auth(token),
    )
    assert r.status_code == 404


async def test_update_finding_status_invalid(client: AsyncClient):
    token = await register_and_login(client, "upd-invalid@example.com")
    r = await client.patch(
        "/findings/some-id/status",
        json={"status": "not_a_real_status"},
        headers=auth(token),
    )
    assert r.status_code == 422
