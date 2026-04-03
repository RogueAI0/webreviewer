from fastapi import APIRouter, Depends, HTTPException, Query, BackgroundTasks
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from core.database import get_db, AsyncSessionLocal
from models.finding import Finding, RiskLevel, FindingStatus
from models.keyword import Keyword
from models.user import User
from schemas.finding import FindingOut, FindingStatusUpdate, FindingSentimentUpdate, FindingStats
from routers.auth import get_current_user
from services.osint_sources import gather_all_sources
from services.matcher import matches, find_best_snippet
from services.risk_scorer import compute_risk_score
from services.alerting import dispatch_alerts
from typing import Optional
from datetime import datetime, timezone
from pydantic import BaseModel


class ScanRequest(BaseModel):
    keyword_ids: Optional[list[str]] = None

router = APIRouter(prefix="/findings", tags=["findings"])


@router.get("", response_model=list[FindingOut])
async def list_findings(
    risk_level: Optional[RiskLevel] = None,
    status: Optional[FindingStatus] = None,
    keyword_id: Optional[str] = None,
    source: Optional[str] = None,
    limit: int = Query(50, le=200),
    offset: int = 0,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = select(Finding).where(Finding.owner_id == user.id)
    if risk_level:
        q = q.where(Finding.risk_level == risk_level)
    if status:
        q = q.where(Finding.status == status)
    if keyword_id:
        q = q.where(Finding.keyword_id == keyword_id)
    if source:
        q = q.where(Finding.source == source)
    q = q.order_by(Finding.found_at.desc()).offset(offset).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.get("/stats", response_model=FindingStats)
async def get_stats(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    base = select(func.count()).where(Finding.owner_id == user.id)
    total = (await db.execute(base)).scalar_one()

    async def count_by(field, value):
        r = await db.execute(
            select(func.count()).where(Finding.owner_id == user.id, field == value)
        )
        return r.scalar_one()

    return FindingStats(
        total=total,
        new=await count_by(Finding.status, FindingStatus.new),
        critical=await count_by(Finding.risk_level, RiskLevel.critical),
        high=await count_by(Finding.risk_level, RiskLevel.high),
        medium=await count_by(Finding.risk_level, RiskLevel.medium),
        low=await count_by(Finding.risk_level, RiskLevel.low),
        resolved=await count_by(Finding.status, FindingStatus.resolved),
    )


@router.patch("/{finding_id}/status", response_model=FindingOut)
async def update_status(
    finding_id: str,
    body: FindingStatusUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Finding).where(Finding.id == finding_id, Finding.owner_id == user.id)
    )
    finding = result.scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    finding.status = body.status
    return finding


@router.patch("/{finding_id}/sentiment", response_model=FindingOut)
async def update_sentiment(
    finding_id: str,
    body: FindingSentimentUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Manually correct the sentiment label on a finding."""
    result = await db.execute(
        select(Finding).where(Finding.id == finding_id, Finding.owner_id == user.id)
    )
    finding = result.scalar_one_or_none()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    finding.sentiment_label = body.sentiment_label
    if body.sentiment_score is not None:
        finding.sentiment_score = body.sentiment_score
    else:
        # Map label to a canonical score when no explicit score is given
        finding.sentiment_score = {"positive": 0.5, "negative": -0.5, "neutral": 0.0}.get(body.sentiment_label, 0.0)
    finding.sentiment_corrected = True
    return finding


@router.get("/timeline")
async def findings_timeline(
    keyword_id: Optional[str] = None,
    days: int = Query(30, ge=7, le=365),
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Daily findings count + average sentiment score for the last N days.
    Optional filter by keyword_id.
    """
    from datetime import timedelta
    from sqlalchemy import cast, Date as SADate

    since = datetime.now(timezone.utc) - timedelta(days=days)
    q = select(
        cast(Finding.found_at, SADate).label("day"),
        func.count(Finding.id).label("count"),
        func.avg(Finding.sentiment_score).label("avg_sentiment"),
    ).where(
        Finding.owner_id == user.id,
        Finding.found_at >= since,
    )
    if keyword_id:
        q = q.where(Finding.keyword_id == keyword_id)
    q = q.group_by("day").order_by("day")
    rows = (await db.execute(q)).all()
    return [
        {
            "date": str(row.day),
            "count": row.count,
            "avg_sentiment": round(float(row.avg_sentiment), 3) if row.avg_sentiment is not None else None,
        }
        for row in rows
    ]


@router.post("/scan", status_code=202)
async def trigger_scan(
    body: ScanRequest,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Trigger an on-demand OSINT scan for active keywords."""
    q = select(Keyword).where(Keyword.owner_id == user.id, Keyword.is_active == True)
    if body.keyword_ids:
        q = q.where(Keyword.id.in_(body.keyword_ids))
    result = await db.execute(q)
    keywords = result.scalars().all()

    # Pass only serialisable data — background tasks run after the request
    # session closes, so we open a fresh session inside the task.
    keyword_data = [
        {"id": kw.id, "term": kw.term, "match_type": kw.match_type,
         "fuzzy_threshold": kw.fuzzy_threshold, "category": kw.category,
         "alert_on_match": kw.alert_on_match}
        for kw in keywords
    ]
    background_tasks.add_task(_run_scan, keyword_data, user.id, user.email)
    return {"message": f"Scan started for {len(keywords)} keywords"}


async def _run_scan(keyword_data: list[dict], owner_id: str, owner_email: str):
    """Background scan — opens its own DB session independent of the request."""
    import structlog
    log = structlog.get_logger()

    async with AsyncSessionLocal() as db:
        for kw_dict in keyword_data:
            try:
                raw_results = await gather_all_sources(kw_dict["term"])
            except Exception as exc:
                log.warning("scan_source_error", term=kw_dict["term"], error=str(exc))
                continue

            for raw in raw_results:
                try:
                    text = (raw.get("snippet") or "") + (raw.get("title") or "")

                    # Reconstruct a lightweight keyword object for the matcher
                    from models.keyword import Keyword as KWModel, MatchType
                    kw = KWModel()
                    kw.term = kw_dict["term"]
                    kw.match_type = kw_dict["match_type"]
                    kw.fuzzy_threshold = kw_dict["fuzzy_threshold"]

                    matched, confidence = matches(kw, text)
                    if not matched:
                        continue

                    snippet = find_best_snippet(text, kw_dict["term"])
                    risk_score, risk_level = compute_risk_score(
                        source_type=raw.get("source_type", "unknown"),
                        match_confidence=confidence,
                        snippet=snippet,
                        keyword_category=kw_dict.get("category") or "",
                    )

                    finding = Finding(
                        keyword_id=kw_dict["id"],
                        owner_id=owner_id,
                        source=raw["source"],
                        source_url=raw.get("source_url"),
                        source_type=raw.get("source_type"),
                        title=raw.get("title"),
                        snippet=snippet,
                        risk_level=risk_level,
                        risk_score=risk_score,
                        match_confidence=confidence,
                        found_at=raw.get("found_at", datetime.now(timezone.utc)),
                        extra=raw.get("extra"),
                    )
                    db.add(finding)

                    # Update hit count
                    kw_row = await db.get(KWModel, kw_dict["id"])
                    if kw_row:
                        kw_row.hit_count = (kw_row.hit_count or 0) + 1

                    await db.flush()

                    if kw_dict.get("alert_on_match"):
                        await dispatch_alerts(finding, email=owner_email)

                except Exception as exc:
                    log.warning("scan_result_error", error=str(exc))
                    continue

        await db.commit()
        log.info("scan_complete", keywords=len(keyword_data))
