"""
Async web spider.

Depth rules
-----------
- Each followed link increments depth by 1 — EXCEPT pagination links.
- Pagination links (e.g. ?page=2, /page/3, ?p=4, &offset=20) are treated
  as the same depth as their parent when pagination_same_depth=True.
  This mirrors the real-world behaviour where numbered pages at the bottom
  of a results page are "more of the same content", not a new layer of the site.
"""
import asyncio
import json
import re
import structlog
from collections import deque
from datetime import datetime, timezone
from urllib.parse import urljoin, urlparse, urldefrag, parse_qs
from typing import Optional

import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.database import AsyncSessionLocal
from models.spider import CrawlJob, CrawledPage, CrawlStatus
from models.keyword import Keyword
from models.finding import Finding
from services.matcher import matches, find_best_snippet
from services.risk_scorer import compute_risk_score
from services.alerting import dispatch_alerts
from services.sentiment import analyze_sentiment
from services.useragent import random_headers

log = structlog.get_logger()

_STRIP_TAGS = re.compile(r'<(script|style|noscript|head|meta|link)[^>]*>.*?</\1>', re.S | re.I)
_HTML_TAGS  = re.compile(r'<[^>]+>')
_WHITESPACE = re.compile(r'\s+')
_TITLE_RE   = re.compile(r'<title[^>]*>(.*?)</title>', re.S | re.I)
_HREF_RE    = re.compile(r'href=["\']([^"\'#][^"\']*)["\']', re.I)

# Query param names that indicate pagination (case-insensitive)
_PAGINATION_PARAMS = frozenset({
    'page', 'p', 'pg', 'paged', 'pagenum', 'pageno',
    'offset', 'start', 'from', 'skip',
})
# Path patterns that indicate pagination: /page/N, /p/N, /pagina/N etc.
_PAGINATION_PATH = re.compile(r'/(page|pagina|p|pg|seite)/\d+(/|$)', re.I)


def _is_pagination(url: str) -> bool:
    """Return True if this URL is a paginated variant of another page."""
    parsed = urlparse(url)
    if _PAGINATION_PATH.search(parsed.path):
        return True
    qs = parse_qs(parsed.query)
    return any(k.lower() in _PAGINATION_PARAMS for k in qs)


def _is_onion(url: str) -> bool:
    return urlparse(url).netloc.endswith('.onion')


def _extract_text(html: str) -> str:
    html = _STRIP_TAGS.sub(' ', html)
    html = _HTML_TAGS.sub(' ', html)
    text = _WHITESPACE.sub(' ', html).strip()[:50_000]
    return text.replace('\x00', '')


def _extract_title(html: str) -> Optional[str]:
    m = _TITLE_RE.search(html)
    return _HTML_TAGS.sub('', m.group(1)).strip()[:255] if m else None


def _extract_links(html: str, base_url: str, allowed_domain: str) -> list[str]:
    links = []
    for href in _HREF_RE.findall(html):
        if href.startswith(('mailto:', 'javascript:', 'tel:')):
            continue
        full = urljoin(base_url, href)
        full, _ = urldefrag(full)
        parsed = urlparse(full)
        if parsed.scheme not in ('http', 'https'):
            continue
        if parsed.netloc != allowed_domain:
            continue
        links.append(full)
    return list(dict.fromkeys(links))


def _make_client(use_tor: bool, timeout: float = 20.0) -> httpx.AsyncClient:
    if use_tor:
        from services.tor_client import tor_client
        return tor_client(timeout=timeout)
    return httpx.AsyncClient(
        timeout=timeout,
        headers=random_headers(),
        follow_redirects=True,
        verify=False,
    )


async def run_crawl(job_id: str, owner_email: str) -> None:
    async with AsyncSessionLocal() as db:
        job = await db.get(CrawlJob, job_id)
        if not job:
            return

        job.status     = CrawlStatus.running
        job.started_at = datetime.now(timezone.utc)
        await db.commit()

        kw_result = await db.execute(
            select(Keyword).where(
                Keyword.owner_id == job.owner_id,
                Keyword.is_active == True,
            )
        )
        keywords = kw_result.scalars().all()
        log.info("crawl_keywords_loaded", job_id=job_id, count=len(keywords),
                 terms=[kw.term for kw in keywords])

        try:
            await _crawl(db, job, keywords, owner_email)
            job.status      = CrawlStatus.complete
            job.finished_at = datetime.now(timezone.utc)
        except asyncio.CancelledError:
            job.status = CrawlStatus.stopped
        except Exception as exc:
            log.error("crawl_failed", job_id=job_id, error=str(exc))
            job.status        = CrawlStatus.failed
            job.error_message = str(exc)[:500]
            job.finished_at   = datetime.now(timezone.utc)
        finally:
            await db.commit()


async def _crawl(db: AsyncSession, job: CrawlJob, keywords: list[Keyword], owner_email: str) -> None:
    seed    = job.seed_url
    domain  = urlparse(seed).netloc or job.domain
    use_tor = job.use_tor or _is_onion(seed)
    visited: set[str] = set()
    # Queue entries: (url, depth, is_pagination)
    queue: deque[tuple[str, int]] = deque([(seed, 0)])

    async with _make_client(use_tor) as client:
        while queue and job.pages_crawled < job.max_pages:
            url, depth = queue.popleft()
            if url in visited or depth > job.max_depth:
                continue
            visited.add(url)

            await db.refresh(job)
            if job.status == CrawlStatus.stopped:
                break

            html, status_code, content_type = await _fetch(client, url)

            title = _extract_title(html) if html else None
            text  = _extract_text(html)  if html else ""
            links = _extract_links(html, url, domain) if html else []

            page = CrawledPage(
                job_id=job.id,
                owner_id=job.owner_id,
                url=url,
                depth=depth,
                status_code=status_code,
                content_type=content_type,
                title=title,
                text_content=text[:20_000],
                links_found=len(links),
                keywords_matched=0,
            )
            db.add(page)
            job.pages_crawled += 1

            match_count = 0
            snippet_records: list[dict] = []
            # Compute page-level sentiment once; shared across all keyword findings on this page
            page_sentiment_score, page_sentiment_label = analyze_sentiment(text) if text else (None, None)

            for kw in keywords:
                matched, confidence = matches(kw, text)
                if not matched:
                    continue

                match_count += 1
                snippet = find_best_snippet(text, kw.term)
                snippet_records.append({
                    "keyword": kw.term,
                    "category": kw.category or "",
                    "snippet": snippet,
                    "confidence": round(confidence, 2),
                })

                risk_score, risk_level = compute_risk_score(
                    source_type="crawled_page",
                    match_confidence=confidence,
                    snippet=snippet,
                    keyword_category=kw.category or "",
                )

                finding = Finding(
                    keyword_id=kw.id,
                    owner_id=job.owner_id,
                    source=f"spider:{domain}",
                    source_url=url,
                    source_type="crawled_page",
                    title=title or url,
                    snippet=snippet,
                    risk_level=risk_level,
                    risk_score=risk_score,
                    match_confidence=confidence,
                    sentiment_score=page_sentiment_score,
                    sentiment_label=page_sentiment_label,
                    found_at=datetime.now(timezone.utc),
                    extra={"job_id": job.id, "depth": depth, "domain": domain},
                )
                db.add(finding)

                if kw.alert_on_match:
                    await db.flush()
                    await dispatch_alerts(finding, email=owner_email)

            page.keywords_matched = match_count
            if match_count:
                job.pages_matched += 1
                page.matched_snippets = json.dumps(snippet_records)
                page.sentiment_score, page.sentiment_label = analyze_sentiment(text)

            await db.commit()

            # Enqueue child links — pagination links keep the same depth
            for link in links:
                if link not in visited:
                    is_page = job.pagination_same_depth and _is_pagination(link)
                    child_depth = depth if is_page else depth + 1
                    if child_depth <= job.max_depth:
                        queue.append((link, child_depth))

            log.info(
                "page_crawled",
                job_id=job.id,
                url=url,
                depth=depth,
                status=status_code,
                matches=match_count,
                queue=len(queue),
            )

            await asyncio.sleep(0.5)


async def _fetch(client: httpx.AsyncClient, url: str) -> tuple[Optional[str], Optional[int], Optional[str]]:
    try:
        # Rotate User-Agent on every individual request
        r = await client.get(url, headers=random_headers())
        ct = r.headers.get("content-type", "")
        if "text" not in ct and "html" not in ct:
            return None, r.status_code, ct
        return r.text.replace('\x00', ''), r.status_code, ct
    except Exception as exc:
        log.warning("fetch_error", url=url, error=str(exc))
        return None, None, None
