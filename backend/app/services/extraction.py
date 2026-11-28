"""Structured extraction (decisions, action items, blockers, sentiment) for a saved item."""
from app.db.session import SessionLocal
from app.models import ContextItem
from app.services.llm import LLMError, call_domo_llm


def _clean_list(value, keys=None):
    if not isinstance(value, list):
        return []
    if keys:
        return [{k: str(x.get(k, "")) for k in keys} for x in value if isinstance(x, dict)]
    return [str(x) for x in value if x]


async def run_extraction(item_id: str) -> None:
    """Background task. Updates the item in place; never raises."""
    db = SessionLocal()
    try:
        item = db.get(ContextItem, item_id)
        if not item:
            return
        prompt = (
            f"From this {item.type} content, extract:\n"
            "1. Key decisions mentioned\n2. Action items (owner + task)\n3. Blockers mentioned\n"
            "4. Project status update (1 sentence)\n5. Sentiment (positive/neutral/negative)\n"
            "Return JSON only: { \"decisions\": [], \"action_items\": [{\"owner\": \"\", \"task\": \"\"}], "
            "\"blockers\": [], \"status_line\": \"\", \"sentiment\": \"\" }\n\n"
            f"Content:\n{(item.content_text or '')[:6000]}")
        try:
            result = await call_domo_llm(prompt, expect_json=True, purpose="extract")
            sentiment = str(result.get("sentiment", "")).lower()
            item.decisions = _clean_list(result.get("decisions"))
            item.action_items = _clean_list(result.get("action_items"), ["owner", "task"])
            item.blockers = _clean_list(result.get("blockers"))
            item.status_line = str(result.get("status_line", ""))[:500]
            item.sentiment = sentiment if sentiment in ("positive", "neutral", "negative") else "neutral"
            item.llm_status, item.llm_error = "extracted", ""
        except (LLMError, AttributeError, ValueError) as exc:
            item.llm_status, item.llm_error = "failed", str(exc)[:300]
        db.commit()
    finally:
        db.close()
