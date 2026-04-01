import pytest
from httpx import AsyncClient
from tests.conftest import register_and_login, auth

pytestmark = pytest.mark.asyncio


async def test_register_success(client: AsyncClient):
    r = await client.post("/auth/register", json={
        "email": "new@example.com",
        "password": "Str0ng!Pass",
        "full_name": "New User",
    })
    assert r.status_code == 201
    data = r.json()
    assert data["email"] == "new@example.com"
    assert data["full_name"] == "New User"
    assert "hashed_password" not in data


async def test_register_duplicate_email(client: AsyncClient):
    payload = {"email": "dup@example.com", "password": "Pass123!", "full_name": "Dup"}
    await client.post("/auth/register", json=payload)
    r = await client.post("/auth/register", json=payload)
    assert r.status_code == 400
    assert "already registered" in r.json()["detail"].lower()


async def test_login_success(client: AsyncClient):
    await client.post("/auth/register", json={
        "email": "login@example.com", "password": "Pass123!", "full_name": "Login User"
    })
    r = await client.post("/auth/login", json={"email": "login@example.com", "password": "Pass123!"})
    assert r.status_code == 200
    data = r.json()
    assert "access_token" in data
    assert "refresh_token" in data
    assert data["token_type"] == "bearer"


async def test_login_wrong_password(client: AsyncClient):
    await client.post("/auth/register", json={
        "email": "wrong@example.com", "password": "RealPass1!", "full_name": "User"
    })
    r = await client.post("/auth/login", json={"email": "wrong@example.com", "password": "WrongPass"})
    assert r.status_code == 401


async def test_login_unknown_email(client: AsyncClient):
    r = await client.post("/auth/login", json={"email": "ghost@example.com", "password": "x"})
    assert r.status_code == 401


async def test_me_authenticated(client: AsyncClient):
    token = await register_and_login(client, "me@example.com")
    r = await client.get("/auth/me", headers=auth(token))
    assert r.status_code == 200
    assert r.json()["email"] == "me@example.com"


async def test_me_unauthenticated(client: AsyncClient):
    r = await client.get("/auth/me")
    assert r.status_code == 403  # missing bearer → 403


async def test_me_invalid_token(client: AsyncClient):
    r = await client.get("/auth/me", headers={"Authorization": "Bearer totally.fake.token"})
    assert r.status_code == 401
