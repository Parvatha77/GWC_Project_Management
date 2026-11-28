"""Domo LLM client. ALL AI calls in this app go through call_domo_llm()."""
import json
import re

import httpx

from app.core import config
from app.db.session import SessionLocal
from app.models import LlmCall


class LLMError(Exception):
    pass


class LLMNotConfigured(LLMError):
    pass


def _record(purpose: str, ok: bool, error: str = "") -> None:
    """Log each call for the observability page. Must never break a request."""
    try:
        db = SessionLocal()
        db.add(LlmCall(purpose=purpose, ok=ok, error=error[:500]))
        db.commit()
        db.close()
    except Exception:
        pass


def _extract_text(data: dict) -> str:
    """Domo text-generation returns {"choices": [{"output": "..."}], ...}; tolerate variants."""
    choices = data.get("choices")
    if isinstance(choices, list) and choices and isinstance(choices[0], dict):
        choice = choices[0]
        for key in ("output", "text", "content"):
            if isinstance(choice.get(key), str):
                return choice[key]
        if isinstance(choice.get("message"), dict):
            return choice["message"].get("content", "")
    for key in ("output", "response", "text", "content", "result"):
        if isinstance(data.get(key), str):
            return data[key]
    raise LLMError("Unrecognised Domo LLM response shape")


def _parse_json(text: str):
    clean = re.sub(r"```json|```", "", text).strip()
    try:
        return json.loads(clean)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}|\[.*\]", clean, re.DOTALL)   # first JSON block in prose
        if match:
            return json.loads(match.group(0))
        raise


async def call_domo_llm(prompt: str, expect_json: bool = False,
                        purpose: str = "general", max_tokens: int = 1000):
    if not config.llm_configured():
        _record(purpose, False, "not configured")
        raise LLMNotConfigured("DOMO_ACCESS_TOKEN / DOMO_SUBDOMAIN / DOMO_MODEL are not set")
    headers = {"X-DOMO-Developer-Token": config.DOMO_ACCESS_TOKEN,
               "Content-Type": "application/json"}
    payload = {"input": prompt, "model": config.DOMO_MODEL}
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            response = await client.post(config.DOMO_LLM_URL, headers=headers, json=payload)
        if response.status_code >= 400:
            raise LLMError(f"Domo LLM HTTP {response.status_code}")
        text = _extract_text(response.json())
        result = _parse_json(text) if expect_json else text
        _record(purpose, True)
        return result
    except LLMError as exc:
        _record(purpose, False, str(exc))
        raise
    except Exception as exc:       # network, JSON parse, ... -> never crash callers
        _record(purpose, False, type(exc).__name__)
        raise LLMError(f"Domo LLM call failed: {type(exc).__name__}") from exc
