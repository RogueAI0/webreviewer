from pydantic import BaseModel
from typing import Optional, Any
from datetime import datetime
from models.finding import RiskLevel, FindingStatus


class FindingOut(BaseModel):
    id: str
    keyword_id: str
    source: str
    source_url: Optional[str]
    source_type: Optional[str]
    title: Optional[str]
    snippet: Optional[str]
    risk_level: RiskLevel
    risk_score: float
    match_confidence: float
    sentiment_score: Optional[float] = None
    sentiment_label: Optional[str] = None
    sentiment_corrected: bool = False
    status: FindingStatus
    is_alerted: bool
    extra: Optional[Any]
    found_at: datetime
    created_at: datetime

    class Config:
        from_attributes = True


class FindingStatusUpdate(BaseModel):
    status: FindingStatus


class FindingSentimentUpdate(BaseModel):
    sentiment_label: str   # positive | negative | neutral
    sentiment_score: Optional[float] = None


class FindingStats(BaseModel):
    total: int
    new: int
    critical: int
    high: int
    medium: int
    low: int
    resolved: int
