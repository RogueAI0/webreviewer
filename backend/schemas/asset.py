from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from models.asset import AssetType


class AssetCreate(BaseModel):
    asset_type: AssetType
    label: str = Field(..., min_length=1, max_length=255)
    site_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None   # plaintext on the way in; encrypted at rest
    domain: Optional[str] = None
    notes: Optional[str] = None


class AssetUpdate(BaseModel):
    label: Optional[str] = None
    site_url: Optional[str] = None
    username: Optional[str] = None
    password: Optional[str] = None   # send only if changing
    domain: Optional[str] = None
    notes: Optional[str] = None


class AssetOut(BaseModel):
    id: str
    asset_type: AssetType
    label: str
    site_url: Optional[str]
    username: Optional[str]
    has_password: bool          # never expose the actual password over the API
    domain: Optional[str]
    notes: Optional[str]
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class AssetWithPassword(AssetOut):
    """Returned only by the explicit reveal endpoint."""
    password: Optional[str]
