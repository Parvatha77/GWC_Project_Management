# Project Intelligence Dashboard

React + FastAPI app that ingests Microsoft 365 email (bot on CC) and Teams chat messages, assigns them
to projects (LLM-suggested, user-confirmed), extracts decisions / action items / blockers / sentiment with
the **Domo LLM**, and builds per-project summaries.

## Structure

```
.
├── backend/              # FastAPI
│   ├── .env              # secrets (git-ignored) - fill in DOMO_ACCESS_TOKEN
│   ├── .env.example      # template
│   ├── requirements.txt
│   ├── data/             # local SQLite DB (git-ignored, created on first run)
│   └── app/
│       ├── main.py       # app + lifespan + CORS
│       ├── core/         # config (env-driven settings)
│       ├── db/           # engine, session, Base
│       ├── models/       # SQLAlchemy entities
│       ├── schemas/      # pydantic request models
│       ├── services/     # graph.py (Microsoft Graph), llm.py (Domo LLM), extraction.py,
│       │                 # project_matching.py, serializers.py
│       └── api/          # router.py + routes/ (ingest, suggest, items, projects, analytics)
└── frontend/             # React 18 + Vite + Tailwind + Recharts
    └── src/
        ├── api/          # axios client
        ├── hooks/        # useProjects, useIngest, usePoll
        └── components/   # Analytics, Projects, ProjectDetail, FetchPanel, SuggestProject,
                          # Observability, Sidebar, ui/
```

## Run

1. Fill in `backend/.env` (copy from `backend/.env.example` if needed). Set `DOMO_ACCESS_TOKEN`, `DOMO_SUBDOMAIN` and `DOMO_MODEL`.
   The frontend needs no environment file.
2. Backend (Python 3.11+):
   ```
   cd backend
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. Frontend:
   ```
   cd frontend
   npm install
   npm run dev          # http://localhost:5173, proxies /api to http://127.0.0.1:8000
   ```
   If port 8000 is busy: run the backend on another port and start the frontend with
   `API_TARGET=http://127.0.0.1:<port> npm run dev`.

API docs: http://localhost:8000/docs

## Environment variables

| Variable | Purpose |
|---|---|
| `DOMO_ACCESS_TOKEN` | Domo developer token (sent as `X-DOMO-Developer-Token`) |
| `DOMO_SUBDOMAIN` | Your Domo subdomain; calls go to `https://<subdomain>.domo.com/api/ai/v1/text/generation` |
| `DOMO_MODEL` | Domo model ID, e.g. `domo.domo_ai.domogpt-small-v2.1:anthropic` |
| `GRAPH_CLIENT_ID`, `GRAPH_CLIENT_SECRET`, `GRAPH_TENANT_ID` | Azure app registration (also read from `CLIENT_ID` / `CLIENT_SECRET` / `TENANT_ID`) |
| `BOT_EMAIL` | Mailbox to read (default `armbi@gwcdata.ai`) |
| `EMAIL_REQUIRE_CC` | `true` = only emails where the bot is on CC |
| `DATABASE_URL` | Optional; defaults to SQLite in `backend/data/`. Use PostgreSQL in production. |

## Graph permissions used (Application)
`Mail.Read`, `Chat.ReadBasic.All`, `ChatMessage.Read.All`, `Files.Read.All`, `User.Read.All`.

## Managing saved items
- **Move** an item (or a selection) to another or a new project: Activity tab -> select rows -> *Move to project*.
- **Merge** a project into another (Projects table or project header -> *Merge into...*): all items move across,
  keywords are combined, empty client/PM/deadline are filled from the merged project, and the old project is removed.
- **Delete** items or a whole project: removes them from this app only. Their Graph message IDs are freed, so the
  next *Fetch Emails / Fetch Chats* returns them again - no need to create new test data.
- API: `PATCH /api/items/{id}`, `DELETE /api/items/{id}`, `POST /api/items/bulk`, `DELETE /api/projects/{id}`, `POST /api/projects/{id}/merge`,
  `GET /api/search?q=`.

## Design notes
- **No mark-as-read.** `PATCH /messages/{id}` needs `Mail.ReadWrite`, which the app does not have.
  De-duplication is by `source_id`, so re-fetching never re-saves a message.
- **Chat scope.** Reads the chats in the `allowed_chats` table; if empty, the chats the bot account is a member of.
  Because `ChatMessage.Read.All` is tenant-wide, this scoping is enforced in code.
- **LLM failures never crash the app.** Items are still saved (status `failed`, retry from AI Observability);
  project suggestion falls back to keyword matching.
- **Extra schema beyond the original spec:** `projects.deadline`, `context_items.subject/llm_status/llm_error`,
  tables `allowed_chats` and `llm_calls`.
- **Not implemented:** attachment text extraction (names/counts only) and a nightly scheduler
  (use "Regenerate summary", or call `POST /api/projects/{id}/summarise` from a scheduler).

## Privacy
Email bodies and chat text are sent to the Domo LLM; confirm that is permitted for client data.
The local DB holds full message text - treat it as private.
