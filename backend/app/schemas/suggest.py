from pydantic import BaseModel


class ExistingProject(BaseModel):
    id: str
    name: str
    client: str = ""
    keywords: list[str] | str = []


class SuggestIn(BaseModel):
    content_text: str
    existing_projects: list[ExistingProject] = []
