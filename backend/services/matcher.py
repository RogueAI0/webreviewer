"""
Keyword matching engine supporting exact, regex, and fuzzy matching.
"""
import re
from thefuzz import fuzz
from models.keyword import Keyword, MatchType


def matches(keyword: Keyword, text: str) -> tuple[bool, float]:
    """
    Returns (matched, confidence_score 0–100).
    """
    term = keyword.term
    text_lower = text.lower()
    term_lower = term.lower()

    if keyword.match_type == MatchType.exact:
        matched = term_lower in text_lower
        return matched, 100.0 if matched else 0.0

    elif keyword.match_type == MatchType.regex:
        try:
            pattern = re.compile(term, re.IGNORECASE | re.MULTILINE)
            matched = bool(pattern.search(text))
            return matched, 100.0 if matched else 0.0
        except re.error:
            return False, 0.0

    elif keyword.match_type == MatchType.fuzzy:
        # Use token_set_ratio for multi-word tolerance
        score = fuzz.token_set_ratio(term_lower, text_lower)
        matched = score >= keyword.fuzzy_threshold
        return matched, float(score)

    return False, 0.0


def find_best_snippet(text: str, term: str, window: int = 300) -> str:
    """Extract a context snippet around the best matching position."""
    lower = text.lower()
    pos = lower.find(term.lower())
    if pos == -1:
        # Fall back to beginning
        return text[:window]
    start = max(0, pos - window // 2)
    end = min(len(text), pos + window // 2)
    snippet = text[start:end]
    if start > 0:
        snippet = "…" + snippet
    if end < len(text):
        snippet = snippet + "…"
    return snippet
