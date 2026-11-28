from fastapi import APIRouter

from app.schemas.suggest import SuggestIn
from app.services import project_matching

router = APIRouter(tags=["suggest"])


@router.post("/suggest-project")
async def suggest_project(body: SuggestIn):
    return await project_matching.suggest_project(body)
