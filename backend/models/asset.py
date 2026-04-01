from sqlalchemy import String, DateTime, ForeignKey, Text, func, Enum
from sqlalchemy.orm import Mapped, mapped_column
from core.database import Base
import uuid
import enum


class AssetType(str, enum.Enum):
    credential = "credential"
    domain = "domain"


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)

    asset_type: Mapped[AssetType] = mapped_column(Enum(AssetType), nullable=False)
    label: Mapped[str] = mapped_column(String(255), nullable=False)

    # For credential assets
    site_url: Mapped[str] = mapped_column(String(2048), nullable=True)
    username: Mapped[str] = mapped_column(String(512), nullable=True)
    encrypted_password: Mapped[str] = mapped_column(Text, nullable=True)

    # For domain assets (also used as the primary domain for credentials)
    domain: Mapped[str] = mapped_column(String(512), nullable=True, index=True)

    notes: Mapped[str] = mapped_column(Text, nullable=True)

    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
