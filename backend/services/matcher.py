"""
Keyword matching engine supporting exact, regex, and fuzzy matching.
"""
import re
from thefuzz import fuzz
from models.keyword import Keyword, MatchType

# Chunk size for fuzzy scanning — keeps individual comparisons short
_CHUNK_WORDS = 30
_CHUNK_STEP  = 15   # 50 % overlap so matches near chunk boundaries aren't missed


def matches(keyword: Keyword, text: str) -> tuple[bool, float]:
    """
    Returns (matched, confidence_score 0–100).

    Fuzzy strategy: scan the text in overlapping word-windows so that
    partial_ratio / token_set_ratio operate on short strings (fast and
    accurate) rather than the full 50 K-char page body.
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
        # Fast path: exact substring match → score 100
        if term_lower in text_lower:
            return True, 100.0

        # Sliding window fuzzy scan
        words = text.split()
        best_score = 0.0
        for i in range(0, max(1, len(words) - _CHUNK_WORDS + 1), _CHUNK_STEP):
            chunk = ' '.join(words[i:i + _CHUNK_WORDS]).lower()
            score = float(fuzz.partial_ratio(term_lower, chunk))
            if score > best_score:
                best_score = score
            if best_score >= keyword.fuzzy_threshold:
                return True, best_score

        return best_score >= keyword.fuzzy_threshold, best_score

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
