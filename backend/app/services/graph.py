"""Microsoft Graph client (app-only). MSAL caches the token and refreshes it automatically."""
import asyncio
import html
import re
from datetime import datetime

import httpx
import msal

from app.core import config
from app.db.session import SessionLocal
from app.models import AllowedChat

G = "https://graph.microsoft.com/v1.0"
_app = None


class GraphError(Exception):
    def __init__(self, status: int, code: str = "", message: str = ""):
        super().__init__(f"Graph {status} {code}: {message}")
        self.status, self.code, self.message = status, code, message


def _msal():
    global _app
    if _app is None:
        if not config.graph_configured():
            raise GraphError(0, "not_configured", "Graph credentials missing in .env")
        _app = msal.ConfidentialClientApplication(
            config.GRAPH_CLIENT_ID,
            authority=f"https://login.microsoftonline.com/{config.GRAPH_TENANT_ID}",
            client_credential=config.GRAPH_CLIENT_SECRET)
    return _app


async def _token() -> str:
    res = await asyncio.to_thread(
        _msal().acquire_token_for_client, ["https://graph.microsoft.com/.default"])
    if "access_token" not in res:
        raise GraphError(401, res.get("error", "auth_failed"),
                         (res.get("error_description") or "")[:120])
    return res["access_token"]


async def _get(client: httpx.AsyncClient, url: str, params=None, headers=None):
    tok = await _token()
    h = {"Authorization": f"Bearer {tok}", **(headers or {})}
    for attempt in range(3):
        r = await client.get(url, params=params, headers=h)
        if r.status_code == 429 and attempt < 2:
            await asyncio.sleep(min(int(r.headers.get("Retry-After", "2")), 10))
            continue
        break
    if r.status_code != 200:
        e = r.json().get("error", {}) if r.content else {}
        raise GraphError(r.status_code, e.get("code", ""), (e.get("message") or "")[:150])
    return r.json()


def _text(html_or_text: str, limit: int = 20000) -> str:
    s = re.sub(r"<(style|script)[^>]*>.*?</\1>", " ", html_or_text or "", flags=re.S | re.I)
    s = re.sub(r"<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()[:limit]


async def fetch_emails(skip_ids: set[str], limit: int = 50, require_cc: bool | None = None):
    require_cc = config.EMAIL_REQUIRE_CC if require_cc is None else require_cc
    bot = config.BOT_EMAIL.lower()
    out = []
    async with httpx.AsyncClient(timeout=60) as client:
        url = f"{G}/users/{config.BOT_EMAIL}/messages"
        params = {"$top": 50, "$orderby": "receivedDateTime desc",
                  "$select": "id,subject,from,toRecipients,ccRecipients,bodyPreview,body,"
                             "receivedDateTime,hasAttachments"}
        hdr = {"Prefer": 'outlook.body-content-type="text"'}
        pages = 0
        while url and len(out) < limit and pages < 4:
            j = await _get(client, url, params, hdr)
            params, pages = None, pages + 1
            for m in j.get("value", []):
                if m["id"] in skip_ids:
                    continue
                cc = [r["emailAddress"]["address"].lower() for r in m.get("ccRecipients", [])]
                if require_cc and bot not in cc:
                    continue
                atts = []
                if m.get("hasAttachments"):
                    try:
                        a = await _get(client, f"{G}/users/{config.BOT_EMAIL}/messages/{m['id']}/attachments",
                                       {"$select": "name,size"})
                        atts = [{"filename": x.get("name"), "size": x.get("size")} for x in a.get("value", [])]
                    except GraphError:
                        atts = []
                out.append({
                    "id": m["id"], "subject": m.get("subject") or "(no subject)",
                    "from": (m.get("from") or {}).get("emailAddress", {}).get("address", ""),
                    "to": [r["emailAddress"]["address"] for r in m.get("toRecipients", [])],
                    "body_preview": m.get("bodyPreview", ""),
                    "body_text": _text((m.get("body") or {}).get("content", "")),
                    "received_at": m["receivedDateTime"], "attachments": atts})
                if len(out) >= limit:
                    break
            url = j.get("@odata.nextLink")
    return out


def _allowed_chat_ids() -> list[dict]:
    db = SessionLocal()
    try:
        return [{"id": c.chat_id, "label": c.label}
                for c in db.query(AllowedChat).filter(AllowedChat.enabled.is_(True))]
    finally:
        db.close()


async def list_member_chats() -> list[dict]:
    async with httpx.AsyncClient(timeout=60) as client:
        chats, url, params = [], f"{G}/users/{config.BOT_EMAIL}/chats", {"$top": 50}
        while url:
            j = await _get(client, url, params)
            params = None
            chats += [{"id": c["id"], "label": c.get("topic") or f"({c.get('chatType')} chat)"}
                      for c in j.get("value", [])]
            url = j.get("@odata.nextLink")
        return chats


async def fetch_chat_messages(skip_ids: set[str], per_chat: int = 50):
    chats = _allowed_chat_ids() or await list_member_chats()
    out = []
    async with httpx.AsyncClient(timeout=60) as client:
        for c in chats:
            try:
                j = await _get(client, f"{G}/chats/{c['id']}/messages", {"$top": per_chat})
            except GraphError as e:
                if e.status in (403, 404):
                    continue  # skip chats we cannot read
                raise
            for m in j.get("value", []):
                if m.get("messageType") != "message" or m["id"] in skip_ids:
                    continue
                text = _text((m.get("body") or {}).get("content", ""))
                atts = [{"filename": a.get("name") or a.get("contentType", "file")}
                        for a in (m.get("attachments") or [])]
                if not text and not atts:
                    continue
                sender = ((m.get("from") or {}).get("user") or {}).get("displayName", "")
                out.append({"id": m["id"], "chat_id": c["id"], "chat_label": c["label"],
                            "sender": sender, "text": text,
                            "sent_at": m["createdDateTime"], "attachments": atts})
    out.sort(key=lambda x: x["sent_at"], reverse=True)
    return out


def parse_ts(s: str) -> datetime:
    return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
