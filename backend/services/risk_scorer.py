"""
Risk scoring engine. Assigns a 0–100 score and a RiskLevel to a finding
based on source type, keyword category, match confidence, and content signals.
"""
from models.finding import RiskLevel


HIGH_RISK_SOURCES = {"breach_database", "darkweb_paste", "ransomware_leak", "stealer_log"}
MEDIUM_RISK_SOURCES = {"pastebin", "forum", "telegram_channel"}
LOW_RISK_SOURCES = {"news", "social_media", "public_repo"}

SENSITIVE_KEYWORDS = {
    "password", "passwd", "credential", "ssn", "social security",
    "credit card", "cvv", "private key", "api key", "secret",
    "token", "auth", "login", "email", "username",
}


def compute_risk_score(
    source_type: str,
    match_confidence: float,
    snippet: str = "",
    keyword_category: str = "",
) -> tuple[float, RiskLevel]:
    score = 0.0

    # Source weight (0–40 pts)
    if source_type in HIGH_RISK_SOURCES:
        score += 40
    elif source_type in MEDIUM_RISK_SOURCES:
        score += 25
    elif source_type in LOW_RISK_SOURCES:
        score += 10
    else:
        score += 15

    # Match confidence weight (0–30 pts)
    score += (match_confidence / 100) * 30

    # Content signals (0–20 pts)
    text = (snippet + keyword_category).lower()
    sensitive_hits = sum(1 for kw in SENSITIVE_KEYWORDS if kw in text)
    score += min(sensitive_hits * 5, 20)

    # Category boost (0–10 pts)
    if keyword_category in {"credential", "pii", "financial"}:
        score += 10
    elif keyword_category in {"brand", "domain"}:
        score += 5

    score = min(score, 100.0)

    if score >= 80:
        level = RiskLevel.critical
    elif score >= 60:
        level = RiskLevel.high
    elif score >= 35:
        level = RiskLevel.medium
    else:
        level = RiskLevel.low

    return round(score, 1), level
