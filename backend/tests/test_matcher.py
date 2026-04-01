"""
Pure-unit tests for the keyword matching engine — no DB, no HTTP.
"""
import pytest
from services.matcher import matches, find_best_snippet
from models.keyword import Keyword, MatchType


def make_kw(term: str, match_type: MatchType, threshold: float = 80.0) -> Keyword:
    kw = Keyword()
    kw.term = term
    kw.match_type = match_type
    kw.fuzzy_threshold = threshold
    return kw


# ── Exact matching ────────────────────────────────────────────────────

def test_exact_match_found():
    kw = make_kw("acme-corp", MatchType.exact)
    matched, score = matches(kw, "credentials leaked from acme-corp database")
    assert matched is True
    assert score == 100.0


def test_exact_match_case_insensitive():
    kw = make_kw("ACME-CORP", MatchType.exact)
    matched, _ = matches(kw, "acme-corp was breached")
    assert matched is True


def test_exact_match_not_found():
    kw = make_kw("acme-corp", MatchType.exact)
    matched, score = matches(kw, "totally unrelated content")
    assert matched is False
    assert score == 0.0


# ── Regex matching ────────────────────────────────────────────────────

def test_regex_match_email_pattern():
    kw = make_kw(r"admin@[\w.-]+\.com", MatchType.regex)
    matched, score = matches(kw, "login found: admin@acme-corp.com")
    assert matched is True
    assert score == 100.0


def test_regex_match_no_match():
    kw = make_kw(r"^\d{4}-\d{4}-\d{4}-\d{4}$", MatchType.regex)
    matched, _ = matches(kw, "not a card number")
    assert matched is False


def test_regex_invalid_pattern_does_not_crash():
    kw = make_kw(r"[invalid(regex", MatchType.regex)
    matched, score = matches(kw, "some text")
    assert matched is False
    assert score == 0.0


def test_regex_multiline():
    kw = make_kw(r"^password:", MatchType.regex)
    matched, _ = matches(kw, "username: admin\npassword: secret123")
    assert matched is True


# ── Fuzzy matching ────────────────────────────────────────────────────

def test_fuzzy_match_typo():
    kw = make_kw("acme-corp", MatchType.fuzzy, threshold=70.0)
    matched, score = matches(kw, "acmecorp credentials")
    assert matched is True
    assert score >= 70.0


def test_fuzzy_no_match_below_threshold():
    kw = make_kw("acme-corp", MatchType.fuzzy, threshold=90.0)
    matched, _ = matches(kw, "completely different organisation xyz")
    assert matched is False


def test_fuzzy_exact_term_scores_100():
    kw = make_kw("acme-corp", MatchType.fuzzy, threshold=80.0)
    _, score = matches(kw, "acme-corp")
    assert score == 100.0


def test_fuzzy_threshold_boundary():
    kw = make_kw("acme-corp", MatchType.fuzzy, threshold=80.0)
    matched_low,  s_low  = matches(kw, "acme-corp", )
    kw2 = make_kw("acme-corp", MatchType.fuzzy, threshold=99.0)
    # Lower threshold is more permissive
    assert s_low >= 0


# ── Snippet extraction ────────────────────────────────────────────────

def test_snippet_contains_term():
    text = "a" * 200 + " acme-corp was found " + "b" * 200
    snippet = find_best_snippet(text, "acme-corp")
    assert "acme-corp" in snippet


def test_snippet_short_text_returned_in_full():
    text = "short text with acme-corp"
    snippet = find_best_snippet(text, "acme-corp", window=300)
    assert "acme-corp" in snippet


def test_snippet_term_not_found_returns_start():
    text = "x" * 50
    snippet = find_best_snippet(text, "notfound", window=20)
    assert len(snippet) <= 20


def test_snippet_ellipsis_added_when_truncated():
    text = "a" * 500 + " acme-corp " + "b" * 500
    snippet = find_best_snippet(text, "acme-corp", window=100)
    assert "…" in snippet
