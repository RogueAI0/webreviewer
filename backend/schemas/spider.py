from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from models.spider import CrawlStatus


class CrawlJobCreate(BaseModel):
    seed_url: str = Field(..., description="Starting URL or domain (e.g. https://example.com or example.onion)")
    asset_id: Optional[str] = None
    max_depth: int = Field(3, ge=1, le=10)
    max_pages: int = Field(100, ge=1, le=500)
    use_tor: bool = False
    pagination_same_depth: bool = True


class CrawlJobOut(BaseModel):
    id: str
    seed_url: str
    domain: str
    status: CrawlStatus
    max_depth: int
    max_pages: int
    use_tor: bool
    pagination_same_depth: bool
    pages_crawled: int
    pages_matched: int
    error_message: Optional[str]
    started_at: Optional[datetime]
    finished_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


class CrawledPageOut(BaseModel):
    id: str
    job_id: str
    url: str
    depth: int
    status_code: Optional[int]
    title: Optional[str]
    text_content: Optional[str]
    links_found: int
    keywords_matched: int
    matched_snippets: Optional[str] = None   # JSON string: [{keyword, snippet, confidence}]
    sentiment_score: Optional[float] = None  # VADER compound -1..1
    sentiment_label: Optional[str] = None    # positive | negative | neutral
    crawled_at: datetime

    class Config:
        from_attributes = True
