"""Project suggestion: LLM first, keyword matching as a fallback when the LLM is unavailable."""
import json
import re

from app.schemas.suggest import ExistingProject, SuggestIn
from app.services.llm import LLMError, call_domo_llm


def _terms(project: ExistingProject) -> list[str]:
    keywords = project.keywords if isinstance(project.keywords, list) else project.keywords.split(",")
    terms = [project.name, project.client, *keywords]
    return [t.strip().lower() for t in terms if t and len(t.strip()) > 2]


def heuristic_suggestion(body: SuggestIn) -> dict:
    text = body.content_text.lower()
    best, best_score = None, 0
    for project in body.existing_projects:
        score = sum(text.count(term) for term in _terms(project))
        if score > best_score:
            best, best_score = project, score
    if best and best_score:
        return {"suggested_project_id": best.id, "suggested_project_name": best.name,
                "confidence": "high" if best_score >= 3 else "medium",
                "reason": "Keyword match (LLM unavailable)", "source": "heuristic"}
    inferred = re.sub(r"\s+", " ", body.content_text).strip()[:40] or "New project"
    return {"suggested_project_id": None, "suggested_project_name": inferred,
            "confidence": "low", "reason": "No match found (LLM unavailable)", "source": "heuristic"}


async def suggest_project(body: SuggestIn) -> dict:
    projects = [{"id": p.id, "name": p.name, "client": p.client, "keywords": p.keywords}
                for p in body.existing_projects]
    prompt = (
        f"Given this content: {body.content_text[:4000]}\n"
        f"And these existing projects: {json.dumps(projects)}\n"
        "Identify which project this content belongs to based on people names, client names, "
        "project keywords, and topic. If none fit, set suggested_project_id to null and "
        "propose a short name for a new project.\n"
        "Return JSON only: { \"suggested_project_id\": string|null, "
        "\"suggested_project_name\": string, \"confidence\": \"high\"|\"medium\"|\"low\", "
        "\"reason\": string }")
    try:
        result = await call_domo_llm(prompt, expect_json=True, purpose="suggest")
        valid_ids = {p.id for p in body.existing_projects}
        project_id = result.get("suggested_project_id")
        confidence = str(result.get("confidence", "low")).lower()
        return {"suggested_project_id": project_id if project_id in valid_ids else None,
                "suggested_project_name": result.get("suggested_project_name") or "New project",
                "confidence": confidence if confidence in ("high", "medium", "low") else "low",
                "reason": result.get("reason", ""), "source": "llm"}
    except (LLMError, AttributeError, ValueError):
        return heuristic_suggestion(body)
