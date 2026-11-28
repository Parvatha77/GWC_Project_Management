from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.models import ContextItem
from app.services import graph

router = APIRouter(prefix="/ingest", tags=["ingest"])


def _known_ids(db: Session) -> set[str]:
    return {row[0] for row in db.query(ContextItem.source_id).all()}


def _graph_error(exc: graph.GraphError) -> HTTPException:
    return HTTPException(502, {"error": "graph_unavailable", "status": exc.status,
                               "code": exc.code, "message": exc.message})


@router.post("/emails")
async def ingest_emails(db: Session = Depends(get_db)):
    """Fetch emails (bot on CC) not yet saved. De-duplication is by Graph message ID, so we do
    not PATCH isRead (that needs Mail.ReadWrite, which the app does not have)."""
    try:
        items = await graph.fetch_emails(skip_ids=_known_ids(db))
    except graph.GraphError as exc:
        raise _graph_error(exc)
    return {"count": len(items), "items": items}


@router.post("/chats")
async def ingest_chats(db: Session = Depends(get_db)):
    try:
        items = await graph.fetch_chat_messages(skip_ids=_known_ids(db))
    except graph.GraphError as exc:
        raise _graph_error(exc)
    return {"count": len(items), "items": items}
