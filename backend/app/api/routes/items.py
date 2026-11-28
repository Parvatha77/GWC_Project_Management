from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import ContextItem, Project
from app.schemas.item import BulkAction, ItemIn, ItemMove
from app.services.extraction import run_extraction
from app.services.graph import parse_ts

router = APIRouter(prefix="/items", tags=["items"])


@router.post("")
async def save_item(body: ItemIn, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    if not db.get(Project, body.project_id):
        raise HTTPException(404, "Project not found")
    existing = db.query(ContextItem).filter_by(source_id=body.source_id).first()
    if existing:                                    # never re-save the same message
        return {"id": existing.id, "duplicate": True}
    item = ContextItem(project_id=body.project_id, type=body.type, source_id=body.source_id,
                       sender=body.sender, subject=body.subject, content_text=body.content_text,
                       timestamp=parse_ts(body.timestamp), raw_json=body.raw_json)
    db.add(item)
    db.commit()
    tasks.add_task(run_extraction, item.id)         # async LLM extraction, never blocks the request
    return {"id": item.id, "duplicate": False}


@router.patch("/{item_id}")
def move_item(item_id: str, body: ItemMove, db: Session = Depends(get_db)):
    """Re-assign a saved item to another project (fixes a wrong assignment)."""
    item = db.get(ContextItem, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    if not db.get(Project, body.project_id):
        raise HTTPException(404, "Target project not found")
    item.project_id = body.project_id
    db.commit()
    return {"id": item_id, "project_id": body.project_id}


@router.delete("/{item_id}")
def delete_item(item_id: str, db: Session = Depends(get_db)):
    """Remove an item from this app only. Its source_id is freed, so the next fetch
    from Microsoft 365 returns it again."""
    item = db.get(ContextItem, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    db.delete(item)
    db.commit()
    return {"deleted": 1}


@router.post("/bulk")
def bulk_items(body: BulkAction, db: Session = Depends(get_db)):
    items = db.query(ContextItem).filter(ContextItem.id.in_(body.ids)).all() if body.ids else []
    if body.action == "move":
        if not body.project_id or not db.get(Project, body.project_id):
            raise HTTPException(404, "Target project not found")
        for item in items:
            item.project_id = body.project_id
    else:
        for item in items:
            db.delete(item)
    db.commit()
    return {"action": body.action, "affected": len(items)}


@router.post("/{item_id}/retry")
async def retry_extraction(item_id: str, tasks: BackgroundTasks, db: Session = Depends(get_db)):
    item = db.get(ContextItem, item_id)
    if not item:
        raise HTTPException(404, "Item not found")
    item.llm_status, item.llm_error = "pending", ""
    db.commit()
    tasks.add_task(run_extraction, item_id)
    return {"id": item_id, "llm_status": "pending"}
