from datetime import date

from pydantic import BaseModel


class ProjectIn(BaseModel):
    name: str
    client_name: str = ""
    keywords: list[str] = []
    pm_email: str = ""
    deadline: date | None = None


class MergeIn(BaseModel):
    target_id: str


class ProjectPatch(BaseModel):
    name: str | None = None
    client_name: str | None = None
    keywords: list[str] | None = None
    pm_email: str | None = None
    status: str | None = None
    deadline: date | None = None
