import pytest
from httpx import AsyncClient
from tests.conftest import register_and_login, auth

pytestmark = pytest.mark.asyncio

KW_BASE = {"term": "acme-corp", "match_type": "fuzzy", "category": "brand"}


async def test_list_empty(client: AsyncClient):
    token = await register_and_login(client, "kw-list@example.com")
    r = await client.get("/keywords", headers=auth(token))
    assert r.status_code == 200
    assert r.json() == []


async def test_create_keyword(client: AsyncClient):
    token = await register_and_login(client, "kw-create@example.com")
    r = await client.post("/keywords", json=KW_BASE, headers=auth(token))
    assert r.status_code == 201
    data = r.json()
    assert data["term"] == "acme-corp"
    assert data["match_type"] == "fuzzy"
    assert data["hit_count"] == 0
    assert data["is_active"] is True


async def test_create_keyword_too_short(client: AsyncClient):
    token = await register_and_login(client, "kw-short@example.com")
    r = await client.post("/keywords", json={"term": "x"}, headers=auth(token))
    assert r.status_code == 422


async def test_list_returns_own_keywords_only(client: AsyncClient):
    t1 = await register_and_login(client, "kw-own1@example.com")
    t2 = await register_and_login(client, "kw-own2@example.com")
    await client.post("/keywords", json=KW_BASE, headers=auth(t1))
    r = await client.get("/keywords", headers=auth(t2))
    assert r.json() == []  # user2 sees nothing


async def test_update_keyword(client: AsyncClient):
    token = await register_and_login(client, "kw-update@example.com")
    kw = (await client.post("/keywords", json=KW_BASE, headers=auth(token))).json()
    r = await client.patch(
        f"/keywords/{kw['id']}",
        json={"is_active": False, "category": "domain"},
        headers=auth(token),
    )
    assert r.status_code == 200
    assert r.json()["is_active"] is False
    assert r.json()["category"] == "domain"


async def test_update_keyword_not_found(client: AsyncClient):
    token = await register_and_login(client, "kw-notfound@example.com")
    r = await client.patch("/keywords/nonexistent-id", json={"is_active": False}, headers=auth(token))
    assert r.status_code == 404


async def test_delete_keyword(client: AsyncClient):
    token = await register_and_login(client, "kw-delete@example.com")
    kw = (await client.post("/keywords", json=KW_BASE, headers=auth(token))).json()
    r = await client.delete(f"/keywords/{kw['id']}", headers=auth(token))
    assert r.status_code == 204
    # Confirm gone
    r2 = await client.get("/keywords", headers=auth(token))
    assert all(k["id"] != kw["id"] for k in r2.json())


async def test_filter_by_active(client: AsyncClient):
    token = await register_and_login(client, "kw-filter@example.com")
    kw = (await client.post("/keywords", json=KW_BASE, headers=auth(token))).json()
    await client.patch(f"/keywords/{kw['id']}", json={"is_active": False}, headers=auth(token))
    await client.post("/keywords", json={**KW_BASE, "term": "another-term"}, headers=auth(token))

    active = (await client.get("/keywords?is_active=true", headers=auth(token))).json()
    inactive = (await client.get("/keywords?is_active=false", headers=auth(token))).json()
    assert all(k["is_active"] for k in active)
    assert all(not k["is_active"] for k in inactive)


async def test_regex_keyword_roundtrip(client: AsyncClient):
    token = await register_and_login(client, "kw-regex@example.com")
    r = await client.post("/keywords", json={
        "term": r"^admin@.*\.com$",
        "match_type": "regex",
        "category": "credential",
    }, headers=auth(token))
    assert r.status_code == 201
    assert r.json()["match_type"] == "regex"
