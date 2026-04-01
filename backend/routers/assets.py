from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from core.database import get_db
from models.asset import Asset, AssetType
from models.user import User
from schemas.asset import AssetCreate, AssetUpdate, AssetOut, AssetWithPassword
from routers.auth import get_current_user
from services.encryption import encrypt, decrypt
from typing import Optional

router = APIRouter(prefix="/assets", tags=["assets"])


def _to_out(asset: Asset) -> AssetOut:
    return AssetOut(
        id=asset.id,
        asset_type=asset.asset_type,
        label=asset.label,
        site_url=asset.site_url,
        username=asset.username,
        has_password=bool(asset.encrypted_password),
        domain=asset.domain,
        notes=asset.notes,
        created_at=asset.created_at,
        updated_at=asset.updated_at,
    )


@router.get("", response_model=list[AssetOut])
async def list_assets(
    asset_type: Optional[AssetType] = None,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    q = select(Asset).where(Asset.owner_id == user.id)
    if asset_type:
        q = q.where(Asset.asset_type == asset_type)
    result = await db.execute(q.order_by(Asset.created_at.desc()))
    return [_to_out(a) for a in result.scalars().all()]


@router.post("", response_model=AssetOut, status_code=201)
async def create_asset(
    body: AssetCreate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    asset = Asset(
        owner_id=user.id,
        asset_type=body.asset_type,
        label=body.label,
        site_url=body.site_url,
        username=body.username,
        encrypted_password=encrypt(body.password) if body.password else None,
        domain=body.domain,
        notes=body.notes,
    )
    db.add(asset)
    await db.flush()
    return _to_out(asset)


@router.patch("/{asset_id}", response_model=AssetOut)
async def update_asset(
    asset_id: str,
    body: AssetUpdate,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Asset).where(Asset.id == asset_id, Asset.owner_id == user.id)
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    if body.label is not None:
        asset.label = body.label
    if body.site_url is not None:
        asset.site_url = body.site_url
    if body.username is not None:
        asset.username = body.username
    if body.password is not None:
        asset.encrypted_password = encrypt(body.password)
    if body.domain is not None:
        asset.domain = body.domain
    if body.notes is not None:
        asset.notes = body.notes

    return _to_out(asset)


@router.get("/{asset_id}/reveal", response_model=AssetWithPassword)
async def reveal_password(
    asset_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Decrypt and return the stored password for a single asset."""
    result = await db.execute(
        select(Asset).where(Asset.id == asset_id, Asset.owner_id == user.id)
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")

    return AssetWithPassword(
        **_to_out(asset).model_dump(),
        password=decrypt(asset.encrypted_password) if asset.encrypted_password else None,
    )


@router.delete("/{asset_id}", status_code=204)
async def delete_asset(
    asset_id: str,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Asset).where(Asset.id == asset_id, Asset.owner_id == user.id)
    )
    asset = result.scalar_one_or_none()
    if not asset:
        raise HTTPException(status_code=404, detail="Asset not found")
    await db.delete(asset)
