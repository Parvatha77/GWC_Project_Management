"""Model -> JSON-ready dict converters used by the API layer."""
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models import ContextItem, Project, ProjectSummary


def project_out(p: Project, db: Session) -> dict:
    count, last = db.query(func.count(ContextItem.id), func.max(ContextItem.timestamp)) \
        .filter(ContextItem.project_id == p.id).one()
    pending = db.query(func.count(ContextItem.id)).filter(
        ContextItem.project_id == p.id, ContextItem.llm_status == "pending").scalar()
    by_type = dict(db.query(ContextItem.type, func.count(ContextItem.id))
                   .filter(ContextItem.project_id == p.id).group_by(ContextItem.type).all())
    return {"id": p.id, "name": p.name, "client_name": p.client_name, "pm_email": p.pm_email,
            "keywords": [k.strip() for k in (p.keywords or "").split(",") if k.strip()],
            "status": p.status, "deadline": p.deadline.isoformat() if p.deadline else None,
            "last_summarised_at": p.last_summarised_at.isoformat() if p.last_summarised_at else None,
            "created_at": p.created_at.isoformat(), "item_count": count,
            "last_activity": last.isoformat() if last else None, "pending_items": pending,
            "email_count": by_type.get("email", 0), "chat_count": by_type.get("chat_message", 0)}


def item_out(i: ContextItem) -> dict:
    return {"id": i.id, "project_id": i.project_id, "type": i.type, "source_id": i.source_id,
            "sender": i.sender, "subject": i.subject, "content_text": i.content_text,
            "timestamp": i.timestamp.isoformat(), "decisions": i.decisions or [],
            "action_items": i.action_items or [], "blockers": i.blockers or [],
            "status_line": i.status_line, "sentiment": i.sentiment,
            "llm_status": i.llm_status, "llm_error": i.llm_error,
            "attachments": (i.raw_json or {}).get("attachments", [])}


def summary_out(s: ProjectSummary) -> dict:
    return {"id": s.id, "project_id": s.project_id, "summary_date": s.summary_date.isoformat(),
            "overall_status": s.overall_status, "decisions": s.decisions or [],
            "action_items": s.action_items or [], "blockers": s.blockers or [],
            "next_steps": s.next_steps or [], "sentiment_trend": s.sentiment_trend,
            "created_at": s.created_at.isoformat()}
