from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, and_
from core.database import get_db
from models.keyword import Keyword
from models.finding import Finding
from models.user import User
from schemas.keyword import KeywordCreate, KeywordUpdate, KeywordOut
from routers.auth import get_current_user
from typing import Optional

router = APIRouter(prefix="/keywords", tags=["keywords"])


@router.get("/stats")
async def keyword_stats(
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Return each keyword with its total finding count and last found timestamp."""
    result = await db.execute(
        select(
            Keyword,
            func.count(Finding.id).label("hit_count"),
            func.max(Finding.found_at).label("last_found_at"),
        )
        .outerjoin(Finding, and_(Finding.keyword_id == Keyword.id, Finding.owner_id == user.id))
        .where(Keyword.owner_id == user.id)
        .group_by(Keyword.id)
        .order_by(func.count(Finding.id).desc(), Keyword.created_at.desc())
    )
    rows = result.all()
    return [
        {
            "id": kw.id,
            "term": kw.term,
            "category": kw.category,
            "is_active": kw.is_active,
            "hit_count": hit_count,
            "last_found_at": last_found_at.isoformat() if last_found_at else None,
        }
        for kw, hit_count, last_found_at in rows
    ]


@router.get("", response_model=list[KeywordOut])
async def list_keywords(
    category: Optional[str] = None,
    is_active: Optional[bool] = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = select(Keyword).where(Keyword.owner_id == user.id)
    if category:
        q = q.where(Keyword.category == category)
    if is_active is not None:
        q = q.where(Keyword.is_active == is_active)
    result = await db.execute(q.order_by(Keyword.created_at.desc()))
    return result.scalars().all()


@router.post("", response_model=KeywordOut, status_code=201)
async def create_keyword(
    body: KeywordCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    kw = Keyword(**body.model_dump(), owner_id=user.id)
    db.add(kw)
    await db.flush()
    return kw


@router.patch("/{keyword_id}", response_model=KeywordOut)
async def update_keyword(
    keyword_id: str,
    body: KeywordUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Keyword).where(Keyword.id == keyword_id, Keyword.owner_id == user.id)
    )
    kw = result.scalar_one_or_none()
    if not kw:
        raise HTTPException(status_code=404, detail="Keyword not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(kw, field, value)
    return kw


@router.delete("/{keyword_id}", status_code=204)
async def delete_keyword(
    keyword_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Keyword).where(Keyword.id == keyword_id, Keyword.owner_id == user.id)
    )
    kw = result.scalar_one_or_none()
    if not kw:
        raise HTTPException(status_code=404, detail="Keyword not found")
    await db.delete(kw)
