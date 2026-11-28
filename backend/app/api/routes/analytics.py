from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core import config
from app.services import graph
from app.db.session import get_db
from app.models import ContextItem, LlmCall, Project

router = APIRouter(tags=["analytics"])
SCORE = {"positive": 85, "neutral": 60, "negative": 30}


@router.get("/health")
def health():
    return {"ok": True, "graph_configured": config.graph_configured(),
            "llm_configured": config.llm_configured(), "bot_email": config.BOT_EMAIL}


@router.get("/chats")
async def member_chats():
    """Chats the bot account belongs to (to build an allow-list)."""
    try:
        return await graph.list_member_chats()
    except graph.GraphError as e:
        return {"error": e.code or "graph_error", "message": e.message}


@router.get("/analytics")
def analytics(db: Session = Depends(get_db)):
    projects = db.query(Project).all()
    items = db.query(ContextItem).all()
    by_proj = defaultdict(lambda: {"email": 0, "chat_message": 0, "attachments": 0})
    sentiment = defaultdict(lambda: defaultdict(list))
    action_count = 0
    for i in items:
        by_proj[i.project_id][i.type] = by_proj[i.project_id].get(i.type, 0) + 1
        by_proj[i.project_id]["attachments"] += len((i.raw_json or {}).get("attachments", []))
        action_count += len(i.action_items or [])
        if i.sentiment in SCORE:
            wk = i.timestamp.strftime("%G-W%V")
            sentiment[i.project_id][wk].append(SCORE[i.sentiment])
    weeks = sorted({w for d in sentiment.values() for w in d})
    today = date.today()
    deadlines = []
    for p in projects:
        if not p.deadline:
            continue
        start = p.created_at.date()
        total = max((p.deadline - start).days, 1)
        deadlines.append({"project": p.name, "deadline": p.deadline.isoformat(),
                          "days_left": (p.deadline - today).days,
                          "elapsed_pct": max(0, min(100, round((today - start).days / total * 100)))})
    return {
        "kpis": {"active_projects": sum(1 for p in projects if p.status == "active"),
                 "emails": sum(v["email"] for v in by_proj.values()),
                 "chat_messages": sum(v["chat_message"] for v in by_proj.values()),
                 "action_items": action_count},
        "activity": [{"project": p.name, "emails": by_proj[p.id]["email"],
                      "chats": by_proj[p.id]["chat_message"],
                      "attachments": by_proj[p.id]["attachments"]} for p in projects],
        "sentiment": {"weeks": weeks, "series": [
            {"project": p.name,
             "data": [round(sum(sentiment[p.id][w]) / len(sentiment[p.id][w]))
                      if sentiment[p.id].get(w) else None for w in weeks]} for p in projects]},
        "deadlines": deadlines}


@router.get("/observability")
def observability(db: Session = Depends(get_db)):
    names = {p.id: p.name for p in db.query(Project)}
    rows = db.query(ContextItem).order_by(ContextItem.created_at.desc()).limit(100).all()
    week_ago = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=7)
    calls = db.query(LlmCall).filter(LlmCall.created_at >= week_ago).all()

    def rate(type_):
        done = [i for i in db.query(ContextItem).filter_by(type=type_) if i.llm_status != "pending"]
        return round(100 * sum(1 for i in done if i.llm_status == "extracted") / len(done)) if done else None

    sug = [c for c in calls if c.purpose == "suggest"]
    return {
        "log": [{"id": i.id, "timestamp": i.created_at.isoformat(), "type": i.type,
                 "source": i.sender or i.subject, "subject": i.subject,
                 "project": names.get(i.project_id, "?"), "llm_status": i.llm_status,
                 "llm_error": i.llm_error} for i in rows],
        "totals": {"items": db.query(ContextItem).count(),
                   "emails": db.query(ContextItem).filter_by(type="email").count(),
                   "chat_messages": db.query(ContextItem).filter_by(type="chat_message").count(),
                   "llm_calls_week": len(calls),
                   "llm_failures_week": sum(1 for c in calls if not c.ok)},
        "quality": {"email_extraction": rate("email"), "chat_extraction": rate("chat_message"),
                    "project_mapping": round(100 * sum(1 for c in sug if c.ok) / len(sug)) if sug else None}}
