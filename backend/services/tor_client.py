"""
TOR-aware HTTP client.

All requests route through the local TOR SOCKS5 proxy.
Includes circuit renewal via the stem control port.
"""
import asyncio
import httpx
import structlog
from core.config import settings

log = structlog.get_logger()


def _proxy_url() -> str:
    return f"socks5://{settings.TOR_SOCKS_HOST}:{settings.TOR_SOCKS_PORT}"


def tor_client(timeout: float = 30.0) -> httpx.AsyncClient:
    """Return an AsyncClient pre-configured to route through TOR."""
    return httpx.AsyncClient(
        proxy=_proxy_url(),
        timeout=timeout,
        headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; rv:109.0) Gecko/20100101 Firefox/115.0"},
        follow_redirects=True,
        verify=False,          # .onion sites use self-signed certs
    )


async def check_tor_connected() -> dict:
    """Verify TOR is working by hitting the Tor Project's IP-check API."""
    try:
        async with tor_client(timeout=20.0) as client:
            r = await client.get("https://check.torproject.org/api/ip")
            data = r.json()
            return {
                "connected": data.get("IsTor", False),
                "exit_ip": data.get("IP", "unknown"),
            }
    except Exception as exc:
        log.warning("tor_check_failed", error=str(exc))
        return {"connected": False, "exit_ip": None}


def renew_circuit() -> bool:
    """Request a new TOR circuit (new exit IP) via the control port."""
    try:
        from stem import Signal
        from stem.control import Controller
        with Controller.from_port(
            address=settings.TOR_CONTROL_HOST,
            port=settings.TOR_CONTROL_PORT,
        ) as ctrl:
            ctrl.authenticate(password=settings.TOR_CONTROL_PASSWD)
            ctrl.signal(Signal.NEWNYM)
        log.info("tor_circuit_renewed")
        return True
    except Exception as exc:
        log.warning("tor_circuit_renew_failed", error=str(exc))
        return False


async def fetch_onion(url: str, timeout: float = 30.0) -> str:
    """Fetch raw HTML/text from a .onion or clearnet URL via TOR."""
    async with tor_client(timeout=timeout) as client:
        r = await client.get(url)
        r.raise_for_status()
        return r.text
