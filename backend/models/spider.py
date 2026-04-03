from sqlalchemy import String, DateTime, ForeignKey, Text, Integer, Float, Enum, func, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from core.database import Base
import uuid
import enum


class CrawlStatus(str, enum.Enum):
    pending  = "pending"
    running  = "running"
    complete = "complete"
    failed   = "failed"
    stopped  = "stopped"


class CrawlJob(Base):
    __tablename__ = "crawl_jobs"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    owner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)
    asset_id: Mapped[str] = mapped_column(String, ForeignKey("assets.id"), nullable=True)

    seed_url: Mapped[str] = mapped_column(String(2048), nullable=False)
    domain: Mapped[str] = mapped_column(String(512), nullable=False, index=True)

    status: Mapped[CrawlStatus] = mapped_column(Enum(CrawlStatus), default=CrawlStatus.pending)
    max_depth: Mapped[int] = mapped_column(Integer, default=3)
    max_pages: Mapped[int] = mapped_column(Integer, default=100)
    use_tor: Mapped[bool] = mapped_column(Boolean, default=False)
    # Pagination links (?page=N, /page/N) are crawled at the same depth as their
    # parent — they don't increment the depth counter.
    pagination_same_depth: Mapped[bool] = mapped_column(Boolean, default=True)

    pages_crawled: Mapped[int] = mapped_column(Integer, default=0)
    pages_matched: Mapped[int] = mapped_column(Integer, default=0)
    error_message: Mapped[str] = mapped_column(Text, nullable=True)

    started_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), nullable=True)
    finished_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class CrawledPage(Base):
    __tablename__ = "crawled_pages"

    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    job_id: Mapped[str] = mapped_column(String, ForeignKey("crawl_jobs.id"), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(String, ForeignKey("users.id"), nullable=False, index=True)

    url: Mapped[str] = mapped_column(String(2048), nullable=False)
    depth: Mapped[int] = mapped_column(Integer, default=0)
    status_code: Mapped[int] = mapped_column(Integer, nullable=True)
    content_type: Mapped[str] = mapped_column(String(128), nullable=True)

    title: Mapped[str] = mapped_column(String(512), nullable=True)
    text_content: Mapped[str] = mapped_column(Text, nullable=True)
    links_found: Mapped[int] = mapped_column(Integer, default=0)
    keywords_matched: Mapped[int] = mapped_column(Integer, default=0)

    # Populated only for pages with at least one keyword match
    matched_snippets: Mapped[str] = mapped_column(Text, nullable=True)   # JSON array
    sentiment_score: Mapped[float] = mapped_column(Float, nullable=True)  # VADER compound -1..1
    sentiment_label: Mapped[str] = mapped_column(String(20), nullable=True)  # positive/negative/neutral

    crawled_at: Mapped[DateTime] = mapped_column(DateTime(timezone=True), server_default=func.now())
