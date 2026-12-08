# TaskFlow: Task Management App

A full-stack task manager with a **React + Tailwind CSS** frontend, a **FastAPI** backend, and **PostgreSQL** for storage.

```
AI-task-manager/
├── backend/                  FastAPI (Python)
│   ├── app/
│   │   ├── controllers/      HTTP layer: routes, query/path params, status codes
│   │   ├── services/         Business logic (stats, partial updates, not-found rules)
│   │   ├── repositories/     Data access (SQLAlchemy queries only)
│   │   ├── schemas/          DTOs: request validation + response models (Pydantic)
│   │   ├── models/           SQLAlchemy ORM tables
│   │   ├── db/               Engine/session + idempotent sample-data seeding
│   │   ├── core/             Settings, dependency wiring, domain exceptions
│   │   └── main.py           App entrypoint (CORS, error handlers, startup)
│   └── requirements.txt
└── frontend/                 React 19 + Vite + TypeScript + Tailwind CSS v4
    └── src/{api,components,hooks,lib,pages}
```

Request flow: **Controller → Service → Repository**. Each layer only depends on the one below it.

## Features
- **Dashboard**: total, completion rate, overdue, due in 7 days, breakdowns by status and priority, upcoming/overdue and recently updated tasks, team headcount.
- **Tasks**: create, list (search, filter by status/priority, sort, paginate), view details, edit, quick status change, delete with confirmation.
- **Team members**: searchable directory and member detail pages (read-only).
- Tasks and team members are **fully separate**. There is no assignment relationship, API, or UI.

## Prerequisites
- Python 3.11+ (verified on 3.15)
- Node.js 20+ and npm (verified on Node 26 / npm 11)
- PostgreSQL 14+ (verified on 18)

## 1. PostgreSQL setup

Install and start PostgreSQL (macOS/Homebrew example):
```bash
brew install postgresql@18
brew services start postgresql@18
```
Or with Docker:
```bash
docker run -d --name taskmanager-db -p 5432:5432 \
  -e POSTGRES_USER=taskmanager -e POSTGRES_PASSWORD=taskmanager -e POSTGRES_DB=taskmanager \
  postgres:18
```

If you're not using Docker, create the role and database:
```bash
psql -d postgres -c "CREATE ROLE taskmanager WITH LOGIN PASSWORD 'taskmanager';"
psql -d postgres -c "CREATE DATABASE taskmanager OWNER taskmanager;"
```
The tables are created automatically when the backend starts.

## 2. Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # edit DATABASE_URL if your credentials differ
uvicorn app.main:app --reload --port 8000
```
- API docs (Swagger): http://localhost:8000/docs
- Health check: http://localhost:8000/api/health

### Environment variables (`backend/.env`)
| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgresql+psycopg://taskmanager:taskmanager@localhost:5432/taskmanager` | SQLAlchemy connection URL |
| `CORS_ORIGINS` | `http://localhost:5173` | Comma-separated allowed origins |
| `SEED_SAMPLE_DATA` | `true` | Insert sample data on first startup |

## 3. Frontend
```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to http://localhost:8000)
npm run build      # production build in frontend/dist
```
For a production build served separately from the API, set `VITE_API_URL` (see `frontend/.env.example`) and add the frontend's origin to the backend's `CORS_ORIGINS`.

## Sample data
On first startup the backend inserts **12 tasks** covering every status (To Do, In Progress, In Review, Done) and priority (Low, Medium, High, Critical), with due dates relative to the seeding day so some are overdue or due soon. It also inserts **5 team members**.

Seeding runs once only. Each applied seed set is recorded in the `seed_markers` table, so restarts never insert duplicates or bring back sample tasks you deleted. A PostgreSQL advisory lock keeps multiple workers starting at the same time from seeding twice. To reseed from scratch:
```sql
TRUNCATE tasks, team_members, seed_markers RESTART IDENTITY;
```

## REST API
| Method | Path | Description |
|---|---|---|
| GET | `/api/tasks` | List tasks. Query: `status`, `priority`, `search`, `sort_by` (`created_at`, `updated_at`, `due_date`, `title`, `priority`, `status`), `sort_dir` (`asc`/`desc`), `page`, `page_size` (≤100) |
| GET | `/api/tasks/stats` | Dashboard statistics |
| GET | `/api/tasks/{id}` | Task details |
| POST | `/api/tasks` | Create task → `201` |
| PATCH | `/api/tasks/{id}` | Partial update |
| DELETE | `/api/tasks/{id}` | Delete → `204` |
| GET | `/api/team-members` | List team members (`search` optional) |
| GET | `/api/team-members/{id}` | Team member details |
| GET | `/api/health` | API + DB health |

**Validation (DTOs):** `title` is required, whitespace-trimmed, and 3–200 characters. `description` is at most 5000 characters, and blank becomes `null`. `status` and `priority` must be valid enum values. `due_date` must be an ISO date (`YYYY-MM-DD`). Unknown fields are rejected, and `title`, `status`, and `priority` can't be set to `null` on update. Validation errors return `422` with per-field details, which the UI shows next to the matching inputs. Missing resources return `404`.
