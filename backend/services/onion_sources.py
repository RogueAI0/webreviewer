"""
.onion and TOR-routed OSINT sources for dark web monitoring.

All sources accessed here are lawful public indices and paste services
used solely for defensive breach/exposure monitoring.
"""
import asyncio
import re
import structlog
from datetime import datetime, timezone
from services.tor_client import tor_client, fetch_onion

log = structlog.get_logger()

# Public dark web search engine (Ahmia indexes .onion sites)
AHMIA_ONION  = "http://juhanurmihxlp77nkq76byazcldy2hlmovfu2epvl5ankdibsot4csyd.onion/search/?q={query}"
AHMIA_CLEAR  = "https://ahmia.fi/search/?q={query}"     # clearnet fallback

# Public paste / leak aggregator mirrors (all publicly listed indices)
ONION_PASTES = [
    "http://pastes7prism7x5z.onion",           # OnionPaste public index
]


async def search_ahmia(query: str) -> list[dict]:
    """Search Ahmia dark web index for the query term via TOR, fall back to clearnet."""
    results = []
    try:
        url = AHMIA_ONION.format(query=query)
        html = await fetch_onion(url, timeout=30.0)
    except Exception:
        log.info("ahmia_onion_fallback", query=query)
        try:
            async with tor_client() as client:
                r = await client.get(AHMIA_CLEAR.format(query=query))
                html = r.text
        except Exception as exc:
            log.warning("ahmia_clearnet_failed", error=str(exc))
            return []

    # Parse plain text hrefs from search results
    links = re.findall(r'href="(/search/redirect\?[^"]+)"', html)
    titles = re.findall(r'<h4[^>]*>(.*?)</h4>', html, re.DOTALL)

    for i, link in enumerate(links[:10]):
        title = re.sub(r'<[^>]+>', '', titles[i]).strip() if i < len(titles) else "Ahmia Result"
        results.append({
            "source": "ahmia",
            "source_type": "darkweb_index",
            "source_url": f"https://ahmia.fi{link}",
            "title": title,
            "snippet": f"Dark web index match for: {query}",
            "found_at": datetime.now(timezone.utc),
            "extra": {"query": query},
        })
    return results


async def search_onion_pastes(query: str) -> list[dict]:
    """Scan public .onion paste indexes for the query term."""
    results = []
    for base_url in ONION_PASTES:
        try:
            html = await fetch_onion(base_url, timeout=25.0)
            # Look for any occurrence of the query (case-insensitive)
            if query.lower() in html.lower():
                snippet_start = html.lower().find(query.lower())
                snippet = html[max(0, snippet_start - 100): snippet_start + 200]
                snippet = re.sub(r'<[^>]+>', ' ', snippet).strip()
                results.append({
                    "source": "onion_paste",
                    "source_type": "darkweb_paste",
                    "source_url": base_url,
                    "title": f"Paste match: {query}",
                    "snippet": snippet,
                    "found_at": datetime.now(timezone.utc),
                    "extra": {"onion_url": base_url},
                })
        except Exception as exc:
            log.warning("onion_paste_failed", url=base_url, error=str(exc))
    return results


async def search_tor_sources(query: str) -> list[dict]:
    """
    Run all TOR-routed sources concurrently.
    Returns empty list (never raises) if TOR is unavailable —
    the scan continues with clearnet sources.
    """
    try:
        # Quick connectivity check before running full queries
        from services.tor_client import check_tor_connected
        status = await check_tor_connected()
        if not status["connected"]:
            log.info("tor_not_connected_skipping_onion_sources", query=query)
            return []
    except Exception:
        return []

    results = await asyncio.gather(
        search_ahmia(query),
        search_onion_pastes(query),
        return_exceptions=True,
    )
    flat = []
    for r in results:
        if isinstance(r, list):
            flat.extend(r)
    return flat
