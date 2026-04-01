from sqlalchemy import String, Boolean, DateTime, ForeignKey, Text, func, Float, Integer, Enum
from sqlalchemy.orm import Mapped, mapped_column
from core.database import Base
import uuid
import enum


class MatchType(str, enum.Enum):
    exact = "exact"
    regex = "regex"
    fuzzy = "fuzzy"


class Keyword(Base):
    __tablename__ = "keywords"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    term: Mapped[str] = mapped_column(String(512), nullable=False)
    match_type: Mapped[MatchType] = mapped_column(Enum(MatchType), default=MatchType.fuzzy)
    fuzzy_threshold: Mapped[float] = mapped_column(Float, default=80.0)
    category: Mapped[str] = mapped_column(String(100), nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    alert_on_match: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
    hit_count: Mapped[int] = mapped_column(Integer, default=0)
