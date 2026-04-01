from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text
from core.database import get_db
from models.finding import Finding, RiskLevel
from models.keyword import Keyword
from models.user import User
from routers.auth import get_current_user
from datetime import datetime, timezone, timedelta
from pydantic import BaseModel
from typing import Any

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


class TrendPoint(BaseModel):
    date: str
    count: int


class DashboardSummary(BaseModel):
    total_findings: int
    new_findings: int
    active_keywords: int
    critical_count: int
    high_count: int
    trend_7d: list[TrendPoint]
    top_sources: list[dict[str, Any]]
    risk_distribution: dict[str, int]


@router.get("", response_model=DashboardSummary)
async def get_dashboard(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    uid = user.id

    async def scalar(q):
        return (await db.execute(q)).scalar_one_or_none() or 0

    total = await scalar(select(func.count(Finding.id)).where(Finding.owner_id == uid))
    new_ = await scalar(
        select(func.count(Finding.id)).where(Finding.owner_id == uid, Finding.status == "new")
    )
    keywords = await scalar(
        select(func.count(Keyword.id)).where(Keyword.owner_id == uid, Keyword.is_active == True)
    )
    critical = await scalar(
        select(func.count(Finding.id)).where(Finding.owner_id == uid, Finding.risk_level == RiskLevel.critical)
    )
    high = await scalar(
        select(func.count(Finding.id)).where(Finding.owner_id == uid, Finding.risk_level == RiskLevel.high)
    )

    # 7-day trend
    trend = []
    for i in range(6, -1, -1):
        day = datetime.now(timezone.utc) - timedelta(days=i)
        day_start = day.replace(hour=0, minute=0, second=0, microsecond=0)
        day_end = day_start + timedelta(days=1)
        count = await scalar(
            select(func.count(Finding.id)).where(
                Finding.owner_id == uid,
                Finding.found_at >= day_start,
                Finding.found_at < day_end,
            )
        )
        trend.append(TrendPoint(date=day_start.strftime("%Y-%m-%d"), count=count))

    # Top sources
    source_q = (
        select(Finding.source, func.count(Finding.id).label("count"))
        .where(Finding.owner_id == uid)
        .group_by(Finding.source)
        .order_by(text("count DESC"))
        .limit(5)
    )
    source_result = await db.execute(source_q)
    top_sources = [{"source": row[0], "count": row[1]} for row in source_result]

    # Risk distribution
    risk_dist = {}
    for level in RiskLevel:
        risk_dist[level.value] = await scalar(
            select(func.count(Finding.id)).where(
                Finding.owner_id == uid, Finding.risk_level == level
            )
        )

    return DashboardSummary(
        total_findings=total,
        new_findings=new_,
        active_keywords=keywords,
        critical_count=critical,
        high_count=high,
        trend_7d=trend,
        top_sources=top_sources,
        risk_distribution=risk_dist,
    )
