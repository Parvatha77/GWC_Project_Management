from typing import Any, Literal

from pydantic import BaseModel


class ItemMove(BaseModel):
    project_id: str


class BulkAction(BaseModel):
    action: Literal["move", "delete"]
    ids: list[str]
    project_id: str | None = None      # required for "move"


class ItemIn(BaseModel):
    project_id: str
    type: str                      # 'email' | 'chat_message'
    source_id: str                 # Graph message ID (used for de-duplication)
    sender: str = ""
    subject: str = ""
    content_text: str = ""
    timestamp: str
    raw_json: dict[str, Any] = {}
