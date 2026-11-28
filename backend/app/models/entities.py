import uuid
from datetime import datetime, timezone

from sqlalchemy import (JSON, Boolean, Column, Date, DateTime, ForeignKey, Index,
                        String, Text)

from app.db.session import Base


def _uuid() -> str:
    return str(uuid.uuid4())


def _now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


class Project(Base):
    __tablename__ = "projects"
    id = Column(String, primary_key=True, default=_uuid)
    name = Column(String, nullable=False)
    client_name = Column(String, default="")
    pm_email = Column(String, default="")
    keywords = Column(Text, default="")            # comma-separated
    status = Column(String, default="active")
    deadline = Column(Date, nullable=True)         # extra: powers "deadline health"
    last_summarised_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_now)


class ContextItem(Base):
    __tablename__ = "context_items"
    id = Column(String, primary_key=True, default=_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False, index=True)
    type = Column(String, nullable=False)          # 'email' | 'chat_message'
    source_id = Column(String, nullable=False, unique=True)  # Graph message ID (dedup)
    sender = Column(String, default="")
    subject = Column(String, default="")           # extra: email subject / chat name
    content_text = Column(Text, default="")
    timestamp = Column(DateTime, default=_now)
    decisions = Column(JSON, default=list)
    action_items = Column(JSON, default=list)
    blockers = Column(JSON, default=list)
    status_line = Column(Text, default="")
    sentiment = Column(String, default="")
    llm_status = Column(String, default="pending")  # extra: pending | extracted | failed
    llm_error = Column(Text, default="")
    raw_json = Column(JSON, default=dict)
    created_at = Column(DateTime, default=_now)


Index("ix_items_project_ts", ContextItem.project_id, ContextItem.timestamp)


class ProjectSummary(Base):
    __tablename__ = "project_summaries"
    id = Column(String, primary_key=True, default=_uuid)
    project_id = Column(String, ForeignKey("projects.id"), nullable=False, index=True)
    summary_date = Column(Date, default=lambda: _now().date())
    overall_status = Column(Text, default="")
    decisions = Column(JSON, default=list)
    action_items = Column(JSON, default=list)
    blockers = Column(JSON, default=list)
    next_steps = Column(JSON, default=list)
    sentiment_trend = Column(String, default="")
    created_at = Column(DateTime, default=_now)


class AllowedChat(Base):
    """Optional allow-list. If empty, the bot reads the chats it is a member of."""
    __tablename__ = "allowed_chats"
    chat_id = Column(String, primary_key=True)
    label = Column(String, default="")
    enabled = Column(Boolean, default=True)


class LlmCall(Base):
    """One row per Domo LLM call (powers the observability page)."""
    __tablename__ = "llm_calls"
    id = Column(String, primary_key=True, default=_uuid)
    purpose = Column(String, default="")
    ok = Column(Boolean, default=True)
    error = Column(Text, default="")
    created_at = Column(DateTime, default=_now)
