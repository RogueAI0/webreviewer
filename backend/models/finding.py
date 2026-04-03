from sqlalchemy import String, Boolean, DateTime, ForeignKey, Text, func, Float, Integer, Enum, JSON
from sqlalchemy.orm import Mapped, mapped_column
from core.database import Base
import uuid
import enum


class RiskLevel(str, enum.Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class FindingStatus(str, enum.Enum):
    new = "new"
    reviewing = "reviewing"
    resolved = "resolved"
    false_positive = "false_positive"


class Finding(Base):
    __tablename__ = "findings"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    keyword_id: Mapped[str] = mapped_column(String, ForeignKey("keywords.id"), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)

    # Source metadata
    source: Mapped[str] = mapped_column(String(100), nullable=False)
    source_url: Mapped[str] = mapped_column(String(2048), nullable=True)
    source_type: Mapped[str] = mapped_column(String(100), nullable=True)  # paste, forum, breach, etc.

    # Content
    title: Mapped[str] = mapped_column(String(512), nullable=True)
    snippet: Mapped[str] = mapped_column(Text, nullable=True)
    raw_content: Mapped[str] = mapped_column(Text, nullable=True)

    # Risk scoring
    risk_level: Mapped[RiskLevel] = mapped_column(Enum(RiskLevel), default=RiskLevel.medium)
    risk_score: Mapped[float] = mapped_column(Float, default=50.0)  # 0–100
    match_confidence: Mapped[float] = mapped_column(Float, default=100.0)  # fuzzy match score

    # Sentiment (auto-populated from page; can be manually corrected)
    sentiment_score: Mapped[float] = mapped_column(Float, nullable=True)   # VADER compound -1..1
    sentiment_label: Mapped[str]   = mapped_column(String(20), nullable=True)  # positive/negative/neutral
    sentiment_corrected: Mapped[bool] = mapped_column(Boolean, default=False)  # true if human-overridden

    # Status
    status: Mapped[FindingStatus] = mapped_column(Enum(FindingStatus), default=FindingStatus.new)
    is_alerted: Mapped[bool] = mapped_column(Boolean, default=False)

    # Extra metadata
    extra: Mapped[dict] = mapped_column(JSON, nullable=True)

    found_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), onupdate=func.now(), nullable=True)
