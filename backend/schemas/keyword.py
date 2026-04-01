from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from models.keyword import MatchType


class KeywordCreate(BaseModel):
    term: str = Field(..., min_length=2, max_length=512)
    match_type: MatchType = MatchType.fuzzy
    fuzzy_threshold: float = Field(80.0, ge=50.0, le=100.0)
    category: Optional[str] = None
    is_active: bool = True
    alert_on_match: bool = True


class KeywordUpdate(BaseModel):
    term: Optional[str] = None
    match_type: Optional[MatchType] = None
    fuzzy_threshold: Optional[float] = None
    category: Optional[str] = None
    is_active: Optional[bool] = None
    alert_on_match: Optional[bool] = None


class KeywordOut(BaseModel):
    id: str
    term: str
    match_type: MatchType
    fuzzy_threshold: float
    category: Optional[str]
    is_active: bool
    alert_on_match: bool
    hit_count: int
    created_at: datetime

    class Config:
        from_attributes = True
