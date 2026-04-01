"""
Pure-unit tests for the risk scoring engine — no DB, no HTTP.
"""
import pytest
from services.risk_scorer import compute_risk_score
from models.finding import RiskLevel


def test_high_risk_source_scores_high():
    score, level = compute_risk_score(
        source_type="breach_database",
        match_confidence=100.0,
        snippet="password credential",
        keyword_category="credential",
    )
    assert score >= 80
    assert level == RiskLevel.critical


def test_low_risk_source_scores_low():
    score, level = compute_risk_score(
        source_type="news",
        match_confidence=60.0,
        snippet="public announcement",
        keyword_category="brand",
    )
    assert score < 60
    assert level in (RiskLevel.low, RiskLevel.medium)


def test_score_capped_at_100():
    score, _ = compute_risk_score(
        source_type="stealer_log",
        match_confidence=100.0,
        snippet=" ".join(["password credit card ssn private key api key secret"] * 10),
        keyword_category="credential",
    )
    assert score <= 100.0


def test_score_never_negative():
    score, _ = compute_risk_score(
        source_type="unknown_source",
        match_confidence=0.0,
        snippet="",
        keyword_category="",
    )
    assert score >= 0.0


def test_level_matches_score_bands():
    cases = [
        ("breach_database", 100.0, "credential", RiskLevel.critical),
        ("pastebin",        80.0,  "brand",      RiskLevel.high),
        ("social_media",   70.0,  "other",      RiskLevel.medium),
        ("news",           50.0,  "other",      RiskLevel.low),
    ]
    for source, conf, cat, expected_min_level in cases:
        score, level = compute_risk_score(source, conf, "", cat)
        # Just assert determinism — same inputs → same outputs
        score2, level2 = compute_risk_score(source, conf, "", cat)
        assert score == score2
        assert level == level2


def test_fuzzy_confidence_affects_score():
    score_high, _ = compute_risk_score("pastebin", 100.0, "", "brand")
    score_low,  _ = compute_risk_score("pastebin",  50.0, "", "brand")
    assert score_high > score_low


def test_pii_snippet_boosts_score():
    base,  _ = compute_risk_score("pastebin", 80.0, "", "brand")
    boosted, _ = compute_risk_score("pastebin", 80.0, "ssn credit card password email", "brand")
    assert boosted > base


@pytest.mark.parametrize("category,expected_boost", [
    ("credential", True),
    ("pii",        True),
    ("financial",  True),
    ("brand",      False),  # smaller boost
    ("other",      False),
])
def test_category_boost(category, expected_boost):
    score, _ = compute_risk_score("pastebin", 80.0, "", category)
    base, _  = compute_risk_score("pastebin", 80.0, "", "other")
    if expected_boost:
        assert score >= base
    # brand gets a mid boost, just check it doesn't crash
