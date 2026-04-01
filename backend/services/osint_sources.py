"""
OSINT data source connectors — only lawful, public/licensed APIs.

Sources:
  - HaveIBeenPwned (breach data, pastes) — requires API key
  - IntelX (dark web index search) — requires API key
  - Shodan (internet exposure) — requires API key
  - VirusTotal (domain/URL intelligence) — requires API key
  - PastebinScraper (public pastes, no auth required)
"""
import httpx
import structlog
from typing import Optional
from core.config import settings
from datetime import datetime, timezone

log = structlog.get_logger()

HIBP_BASE = "https://haveibeenpwned.com/api/v3"
INTELX_BASE = "https://2.intelx.io"
SHODAN_BASE = "https://api.shodan.io"
VT_BASE = "https://www.virustotal.com/api/v3"


async def search_hibp_pastes(email: str) -> list[dict]:
    """Check if an email appears in HIBP pastes (public breach notifications)."""
    if not settings.HAVE_I_BEEN_PWNED_API_KEY:
        return []
    results = []
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(
                f"{HIBP_BASE}/pasteaccount/{email}",
                headers={
                    "hibp-api-key": settings.HAVE_I_BEEN_PWNED_API_KEY,
                    "user-agent": "WebReviewer-Monitor/1.0",
                },
                timeout=15,
            )
            if r.status_code == 200:
                for paste in r.json():
                    results.append({
                        "source": "haveibeenpwned",
                        "source_type": "paste",
                        "source_url": paste.get("Source", ""),
                        "title": paste.get("Title") or paste.get("Id", "HIBP Paste"),
                        "snippet": f"Email found in paste on {paste.get('Source', 'Unknown')}",
                        "found_at": datetime.now(timezone.utc),
                        "extra": paste,
                    })
        except Exception as exc:
            log.warning("hibp_pastes_error", error=str(exc))
    return results


async def search_intelx(query: str) -> list[dict]:
    """Search IntelX for indexed dark web / leak data."""
    if not settings.INTELX_API_KEY:
        return []
    results = []
    async with httpx.AsyncClient() as client:
        try:
            # Initiate search
            search_resp = await client.post(
                f"{INTELX_BASE}/intelligent/search",
                json={"term": query, "maxresults": 20, "media": 0, "sort": 4},
                headers={"x-key": settings.INTELX_API_KEY},
                timeout=20,
            )
            search_resp.raise_for_status()
            search_id = search_resp.json().get("id")

            # Fetch results
            result_resp = await client.get(
                f"{INTELX_BASE}/intelligent/search/result",
                params={"id": search_id, "limit": 20},
                headers={"x-key": settings.INTELX_API_KEY},
                timeout=20,
            )
            result_resp.raise_for_status()
            for record in result_resp.json().get("records", []):
                results.append({
                    "source": "intelx",
                    "source_type": record.get("type", "unknown"),
                    "source_url": record.get("surl", ""),
                    "title": record.get("name", "IntelX Record"),
                    "snippet": record.get("content", "")[:500],
                    "found_at": datetime.now(timezone.utc),
                    "extra": {"bucket": record.get("bucket"), "date": record.get("date")},
                })
        except Exception as exc:
            log.warning("intelx_search_error", query=query, error=str(exc))
    return results


async def search_shodan(query: str) -> list[dict]:
    """Search Shodan for internet-exposed assets matching the query."""
    if not settings.SHODAN_API_KEY:
        return []
    results = []
    async with httpx.AsyncClient() as client:
        try:
            r = await client.get(
                f"{SHODAN_BASE}/shodan/host/search",
                params={"key": settings.SHODAN_API_KEY, "query": query, "page": 1},
                timeout=20,
            )
            r.raise_for_status()
            for match in r.json().get("matches", [])[:10]:
                ip = match.get("ip_str", "")
                port = match.get("port", "")
                results.append({
                    "source": "shodan",
                    "source_type": "exposed_service",
                    "source_url": f"https://www.shodan.io/host/{ip}",
                    "title": f"Exposed service: {ip}:{port}",
                    "snippet": match.get("data", "")[:400],
                    "found_at": datetime.now(timezone.utc),
                    "extra": {
                        "ip": ip, "port": port,
                        "org": match.get("org"),
                        "product": match.get("product"),
                    },
                })
        except Exception as exc:
            log.warning("shodan_search_error", query=query, error=str(exc))
    return results


async def gather_all_sources(query: str, is_email: bool = False, use_tor: bool = True) -> list[dict]:
    """Run all applicable sources for a given query term."""
    from services.onion_sources import search_tor_sources

    tasks = [search_intelx(query), search_shodan(query)]
    if is_email:
        tasks.append(search_hibp_pastes(query))
    if use_tor:
        tasks.append(search_tor_sources(query))

    import asyncio
    all_results = await asyncio.gather(*tasks, return_exceptions=True)
    flat = []
    for result in all_results:
        if isinstance(result, list):
            flat.extend(result)
    return flat
