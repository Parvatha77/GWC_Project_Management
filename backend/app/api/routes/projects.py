from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import ContextItem, Project, ProjectSummary
from app.schemas.project import MergeIn, ProjectIn, ProjectPatch
from app.services.llm import LLMError, call_domo_llm
from app.services.serializers import item_out, project_out, summary_out

router = APIRouter(prefix="/projects", tags=["projects"])


def _get_project(db: Session, project_id: str) -> Project:
    project = db.get(Project, project_id)
    if not project:
        raise HTTPException(404, "Project not found")
    return project


@router.get("")
def list_projects(db: Session = Depends(get_db)):
    return [project_out(p, db) for p in db.query(Project).order_by(Project.created_at)]


@router.post("")
def create_project(body: ProjectIn, db: Session = Depends(get_db)):
    if not body.name.strip():
        raise HTTPException(422, "Project name is required")
    project = Project(name=body.name.strip(), client_name=body.client_name,
                      keywords=",".join(k.strip() for k in body.keywords if k.strip()),
                      pm_email=body.pm_email, deadline=body.deadline)
    db.add(project)
    db.commit()
    return project_out(project, db)


@router.patch("/{project_id}")
def update_project(project_id: str, body: ProjectPatch, db: Session = Depends(get_db)):
    project = _get_project(db, project_id)
    data = body.model_dump(exclude_unset=True)
    if "keywords" in data:
        data["keywords"] = ",".join(k.strip() for k in data["keywords"] if k.strip())
    for key, value in data.items():
        setattr(project, key, value)
    db.commit()
    return project_out(project, db)


@router.post("/{project_id}/merge")
def merge_project(project_id: str, body: MergeIn, db: Session = Depends(get_db)):
    """Merge this project INTO the target: all items move across, keywords are combined, empty
    target details are filled from this project, and this project (and its stale summaries) is removed."""
    if body.target_id == project_id:
        raise HTTPException(400, "Choose a different project to merge into")
    source = _get_project(db, project_id)
    target = _get_project(db, body.target_id)
    moved = db.query(ContextItem).filter_by(project_id=project_id).update({"project_id": target.id})
    keywords = []
    for kw in (target.keywords or "").split(",") + (source.keywords or "").split(","):
        kw = kw.strip()
        if kw and kw.lower() not in [k.lower() for k in keywords]:
            keywords.append(kw)
    target.keywords = ",".join(keywords)
    for field in ("client_name", "pm_email", "deadline"):
        if not getattr(target, field) and getattr(source, field):
            setattr(target, field, getattr(source, field))
    db.query(ProjectSummary).filter_by(project_id=project_id).delete()
    target.last_summarised_at = None          # next summary covers the merged activity
    db.delete(source)
    db.commit()
    return {"moved_items": moved, "target": project_out(target, db)}


@router.delete("/{project_id}")
def delete_project(project_id: str, db: Session = Depends(get_db)):
    """Delete a project with its items and summaries. The items can be fetched again from
    Microsoft 365 because their source_ids are freed."""
    project = _get_project(db, project_id)
    n_items = db.query(ContextItem).filter_by(project_id=project_id).delete()
    db.query(ProjectSummary).filter_by(project_id=project_id).delete()
    db.delete(project)
    db.commit()
    return {"deleted_items": n_items}


@router.get("/{project_id}/items")
def project_items(project_id: str, db: Session = Depends(get_db)):
    _get_project(db, project_id)
    rows = db.query(ContextItem).filter_by(project_id=project_id).order_by(ContextItem.timestamp.desc())
    return [item_out(i) for i in rows]


@router.get("/{project_id}/summary")
def latest_summary(project_id: str, db: Session = Depends(get_db)):
    _get_project(db, project_id)
    summary = db.query(ProjectSummary).filter_by(project_id=project_id) \
        .order_by(ProjectSummary.created_at.desc()).first()
    return summary_out(summary) if summary else None


def _items_text(items: list[ContextItem], budget: int = 15000) -> str:
    lines, used = [], 0
    for i in items:
        line = (f"[{i.timestamp:%Y-%m-%d %H:%M}] {i.type} from {i.sender}: "
                f"{(i.subject + ' - ') if i.subject else ''}{(i.content_text or '')[:1500]}")
        if used + len(line) > budget:
            break
        lines.append(line)
        used += len(line)
    return "\n".join(lines)


@router.post("/{project_id}/summarise")
async def summarise(project_id: str, variant: str = "summary", db: Session = Depends(get_db)):
    """variant=summary (saved) | variant=suggestions ("how to impress the client", not saved)."""
    project = _get_project(db, project_id)
    query = db.query(ContextItem).filter_by(project_id=project_id)
    if variant == "suggestions":
        items = query.order_by(ContextItem.timestamp.desc()).limit(60).all()
    else:
        items = []
        if project.last_summarised_at:
            items = query.filter(ContextItem.timestamp > project.last_summarised_at) \
                .order_by(ContextItem.timestamp).all()
        if not items:                          # nothing new: summarise recent activity instead
            items = list(reversed(query.order_by(ContextItem.timestamp.desc()).limit(60).all()))
    if not items:
        raise HTTPException(400, "No items to summarise for this project yet")
    text = _items_text(items)
    try:
        if variant == "suggestions":
            result = await call_domo_llm(
                f"Project: {project.name} (client: {project.client_name})\nRecent activity:\n{text}\n\n"
                "Give 4 concise, specific suggestions for how the project team can impress the "
                "client at the next meeting, based only on this activity. "
                "Return JSON: { \"suggestions\": [{\"title\": \"\", \"detail\": \"\"}] }",
                expect_json=True, purpose="suggestions", max_tokens=1200)
            return {"suggestions": result.get("suggestions", [])}
        result = await call_domo_llm(
            f"Summarise this week's project activity for {project.name}:\n{text}\n\n"
            "Return JSON only: { \"overall_status\": \"\", \"decisions\": [], "
            "\"action_items\": [{\"owner\": \"\", \"task\": \"\"}], \"blockers\": [], "
            "\"next_steps\": [], \"sentiment_trend\": \"\" }",
            expect_json=True, purpose="summarise", max_tokens=1500)
    except (LLMError, AttributeError, ValueError) as exc:
        raise HTTPException(502, {"error": "llm_unavailable", "message": str(exc)})
    summary = ProjectSummary(
        project_id=project_id, overall_status=str(result.get("overall_status", "")),
        decisions=result.get("decisions", []), action_items=result.get("action_items", []),
        blockers=result.get("blockers", []), next_steps=result.get("next_steps", []),
        sentiment_trend=str(result.get("sentiment_trend", "")))
    db.add(summary)
    project.last_summarised_at = datetime.now(timezone.utc).replace(tzinfo=None)
    db.commit()
    return summary_out(summary)
