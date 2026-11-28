"""Application settings, loaded from environment variables.

Reads backend/.env only (the frontend never sees these values). Nothing here is logged.
"""
import os
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parents[2]

load_dotenv(BACKEND_DIR / ".env")


def _get(*names: str, default: str = "") -> str:
    for name in names:
        value = os.getenv(name)
        if value and value.strip():
            return value.strip().strip('"').strip("'")
    return default


# --- Domo LLM (used for ALL AI calls) ---
DOMO_ACCESS_TOKEN = _get("DOMO_ACCESS_TOKEN")
DOMO_SUBDOMAIN = _get("DOMO_SUBDOMAIN").replace("https://", "").replace("http://", "") \
    .split(".domo.com")[0].strip("/")
DOMO_MODEL = _get("DOMO_MODEL")
DOMO_LLM_URL = (f"https://{DOMO_SUBDOMAIN}.domo.com/api/ai/v1/text/generation"
                if DOMO_SUBDOMAIN else "")

# --- Microsoft Graph (CLIENT_ID / CLIENT_SECRET / TENANT_ID accepted as aliases) ---
GRAPH_CLIENT_ID = _get("GRAPH_CLIENT_ID", "CLIENT_ID")
GRAPH_CLIENT_SECRET = _get("GRAPH_CLIENT_SECRET", "CLIENT_SECRET")
GRAPH_TENANT_ID = _get("GRAPH_TENANT_ID", "TENANT_ID")

# --- Mailbox / ingestion ---
BOT_EMAIL = _get("BOT_EMAIL", default="armbi@gwcdata.ai")
EMAIL_REQUIRE_CC = _get("EMAIL_REQUIRE_CC", default="true").lower() != "false"

# --- Storage ---
_DATA_DIR = BACKEND_DIR / "data"
_DATA_DIR.mkdir(exist_ok=True)
DATABASE_URL = _get("DATABASE_URL", default=f"sqlite:///{_DATA_DIR / 'app.db'}")

# --- Web ---
CORS_ORIGINS = [o.strip() for o in _get(
    "CORS_ORIGINS", default="http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()]


def graph_configured() -> bool:
    return bool(GRAPH_CLIENT_ID and GRAPH_CLIENT_SECRET and GRAPH_TENANT_ID)


def llm_configured() -> bool:
    return bool(DOMO_ACCESS_TOKEN and DOMO_SUBDOMAIN and DOMO_MODEL)
