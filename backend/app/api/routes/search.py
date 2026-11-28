from fastapi import APIRouter, Depends
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import ContextItem, Project

router = APIRouter(tags=["search"])


@router.get("/search")
def search(q: str = "", db: Session = Depends(get_db)):
    """Global search across saved projects and items (simple substring match)."""
    q = q.strip()
    if len(q) < 2:
        return {"projects": [], "items": []}
    like = f"%{q}%"
    projects = db.query(Project).filter(or_(Project.name.ilike(like), Project.client_name.ilike(like),
                                            Project.keywords.ilike(like))).limit(5).all()
    items = db.query(ContextItem).filter(or_(ContextItem.subject.ilike(like), ContextItem.sender.ilike(like),
                                             ContextItem.content_text.ilike(like))) \
        .order_by(ContextItem.timestamp.desc()).limit(8).all()
    names = {p.id: p.name for p in db.query(Project)}
    return {
        "projects": [{"id": p.id, "name": p.name, "client_name": p.client_name} for p in projects],
        "items": [{"id": i.id, "project_id": i.project_id, "project": names.get(i.project_id, "?"),
                   "type": i.type, "title": i.subject or i.sender, "sender": i.sender,
                   "preview": (i.content_text or "")[:140]} for i in items]}
