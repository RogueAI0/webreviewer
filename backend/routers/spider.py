from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks, Query
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from core.database import get_db
from models.spider import CrawlJob, CrawledPage, CrawlStatus
from models.asset import Asset, AssetType
from models.user import User
from schemas.spider import CrawlJobCreate, CrawlJobOut, CrawledPageOut
from routers.auth import get_current_user
from services.spider import run_crawl
from urllib.parse import urlparse
from typing import Optional
import structlog

log = structlog.get_logger()
router = APIRouter(prefix="/spider", tags=["spider"])


def _normalise_url(raw: str) -> str:
    """Ensure the seed has a scheme."""
    raw = raw.strip()
    if raw.endswith('.onion') and not raw.startswith('http'):
        return f"http://{raw}"
    if not raw.startswith('http'):
        return f"https://{raw}"
    return raw


@router.post("/jobs", response_model=CrawlJobOut, status_code=202)
async def start_crawl(
    body: CrawlJobCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    seed   = _normalise_url(body.seed_url)
    domain = urlparse(seed).netloc
    use_tor = body.use_tor or domain.endswith('.onion')

    job = CrawlJob(
        owner_id=user.id,
        asset_id=body.asset_id,
        seed_url=seed,
        domain=domain,
        max_depth=body.max_depth,
        max_pages=body.max_pages,
        pagination_same_depth=body.pagination_same_depth,
        use_tor=use_tor,
    )
    db.add(job)
    await db.flush()
    await db.commit()

    background_tasks.add_task(run_crawl, job.id, user.email)
    log.info("crawl_job_created", job_id=job.id, seed=seed, domain=domain)
    return job


@router.get("/stats")
async def spider_stats(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    from sqlalchemy import func
    uid = user.id
    async def scalar(q):
        return (await db.execute(q)).scalar_one_or_none() or 0

    total_jobs    = await scalar(select(func.count(CrawlJob.id)).where(CrawlJob.owner_id == uid))
    running_jobs  = await scalar(select(func.count(CrawlJob.id)).where(CrawlJob.owner_id == uid, CrawlJob.status == CrawlStatus.running))
    total_pages   = await scalar(select(func.sum(CrawlJob.pages_crawled)).where(CrawlJob.owner_id == uid))
    matched_pages = await scalar(select(func.sum(CrawlJob.pages_matched)).where(CrawlJob.owner_id == uid))
    domains       = await scalar(select(func.count(func.distinct(CrawlJob.domain))).where(CrawlJob.owner_id == uid))
    return {
        "total_jobs": total_jobs,
        "running_jobs": running_jobs,
        "total_pages": int(total_pages),
        "matched_pages": int(matched_pages),
        "domains_crawled": domains,
    }


@router.get("/jobs", response_model=list[CrawlJobOut])
async def list_jobs(
    status: Optional[CrawlStatus] = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = select(CrawlJob).where(CrawlJob.owner_id == user.id)
    if status:
        q = q.where(CrawlJob.status == status)
    result = await db.execute(q.order_by(CrawlJob.created_at.desc()))
    return result.scalars().all()


@router.get("/jobs/{job_id}", response_model=CrawlJobOut)
async def get_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = await db.get(CrawlJob, job_id)
    if not job or job.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@router.post("/jobs/{job_id}/stop", response_model=CrawlJobOut)
async def stop_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = await db.get(CrawlJob, job_id)
    if not job or job.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status == CrawlStatus.running:
        job.status = CrawlStatus.stopped
        await db.commit()
    return job


@router.get("/jobs/{job_id}/pages", response_model=list[CrawledPageOut])
async def list_pages(
    job_id: str,
    limit: int = Query(50, le=200),
    offset: int = 0,
    matched_only: bool = False,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    # Verify ownership
    job = await db.get(CrawlJob, job_id)
    if not job or job.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Job not found")

    q = select(CrawledPage).where(CrawledPage.job_id == job_id)
    if matched_only:
        q = q.where(CrawledPage.keywords_matched > 0)
    q = q.order_by(CrawledPage.crawled_at.desc()).offset(offset).limit(limit)
    result = await db.execute(q)
    return result.scalars().all()


@router.delete("/jobs/{job_id}", status_code=204)
async def delete_job(
    job_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    job = await db.get(CrawlJob, job_id)
    if not job or job.owner_id != user.id:
        raise HTTPException(status_code=404, detail="Job not found")
    # Bulk-delete pages first, then flush so FK constraint is satisfied
    await db.execute(delete(CrawledPage).where(CrawledPage.job_id == job_id))
    await db.flush()
    await db.delete(job)


@router.post("/jobs/bulk", response_model=list[CrawlJobOut], status_code=202)
async def bulk_crawl_domains(
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Start a crawl job for every domain asset owned by the current user."""
    result = await db.execute(
        select(Asset).where(
            Asset.owner_id == user.id,
            Asset.asset_type == AssetType.domain,
        )
    )
    assets = result.scalars().all()
    if not assets:
        raise HTTPException(status_code=404, detail="No domain assets found")

    jobs = []
    for asset in assets:
        raw = asset.site_url or (f"https://{asset.domain}" if asset.domain else None)
        if not raw:
            continue
        seed   = _normalise_url(raw)
        domain = urlparse(seed).netloc
        use_tor = domain.endswith('.onion')
        job = CrawlJob(
            owner_id=user.id,
            asset_id=asset.id,
            seed_url=seed,
            domain=domain,
            use_tor=use_tor,
        )
        db.add(job)
        jobs.append(job)

    if not jobs:
        raise HTTPException(status_code=422, detail="No valid URLs found in domain assets")

    await db.flush()
    await db.commit()

    for job in jobs:
        background_tasks.add_task(run_crawl, job.id, user.email)
        log.info("bulk_crawl_job_created", job_id=job.id, seed=job.seed_url)

    return jobs
