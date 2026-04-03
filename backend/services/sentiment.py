"""
Sentiment analysis for crawled page content using VADER.

VADER (Valence Aware Dictionary and sEntiment Reasoner) is well-suited
for web text — it handles slang, punctuation emphasis, and mixed content
without requiring a model download.
"""
from vaderSentiment.vaderSentiment import SentimentIntensityAnalyzer

_analyzer = SentimentIntensityAnalyzer()

# Max chars to analyse — VADER is fast but we cap for consistency
_MAX_CHARS = 5_000


def analyze_sentiment(text: str) -> tuple[float, str]:
    """
    Analyse the sentiment of *text*.

    Returns
    -------
    (compound_score, label)
        compound_score : float in [-1, 1]  (VADER compound)
        label          : "positive" | "negative" | "neutral"

    Thresholds follow the standard VADER recommendation:
        compound >= 0.05  → positive
        compound <= -0.05 → negative
        otherwise         → neutral
    """
    if not text or len(text.strip()) < 20:
        return 0.0, "neutral"

    scores = _analyzer.polarity_scores(text[:_MAX_CHARS])
    compound: float = scores["compound"]

    if compound >= 0.05:
        label = "positive"
    elif compound <= -0.05:
        label = "negative"
    else:
        label = "neutral"

    return round(compound, 4), label
