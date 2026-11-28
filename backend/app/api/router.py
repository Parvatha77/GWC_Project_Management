from fastapi import APIRouter

from app.api.routes import analytics, ingest, items, projects, search, suggest

api_router = APIRouter(prefix="/api")
for module in (ingest, suggest, items, projects, analytics, search):
    api_router.include_router(module.router)
