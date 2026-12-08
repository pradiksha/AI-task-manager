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
│   │   ├── db/               Engine/session, migration runner, idempotent sample-data seeding
│   │   ├── core/             Settings, dependency wiring, domain exceptions
│   │   └── main.py           App entrypoint (CORS, error handlers, startup)
│   ├── alembic/              Database migrations (versions/0001_baseline, 0002_task_assignee)
│   ├── tests/                pytest: unit/ (service logic) + integration/ (API against PostgreSQL)
│   └── requirements.txt      (+ requirements-dev.txt for tests)
└── frontend/                 React 19 + Vite + TypeScript + Tailwind CSS v4
    └── src/{api,components,hooks,lib,pages,test}   (*.test.ts[x] next to the code, Vitest)
```

Request flow: **Controller → Service → Repository**. Each layer only depends on the one below it.

## Features

- **Dashboard**: total, completion rate, overdue, due in 7 days, breakdowns by status and priority, upcoming/overdue and recently updated tasks, team headcount.
- **Dashboard** also shows the number of **unassigned open tasks**.
- **Tasks**: create, list (search, filter by status/priority/**assignee**, sort, paginate), view details, edit, quick status change, delete with confirmation.
- **Task assignment**: each task can be assigned to **one** team member, reassigned, or unassigned, from the task form or the task detail page's *Assignment* card. The assignee is shown in the task list and task details.
- **Team members**: searchable directory and member detail pages (read-only).

### Data model

```
team_members 1 ──── 0..* tasks        tasks.assignee_id → team_members.id  (nullable, ON DELETE SET NULL)
```

`assignee_id = NULL` means the task is unassigned. Deleting a member unassigns their tasks; it never deletes them.
**Inactive members** can't be newly assigned (`422`). A task that's already assigned to someone who later became inactive keeps them, and the UI marks them "(inactive)".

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

The schema is created and upgraded automatically when the backend starts (see *Database migrations* below).

## 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env               # edit DATABASE_URL if your credentials differ
uvicorn app.main:app --reload --port 8000
python -m uvicorn app.main:app --reload --port 8000
```

- API docs (Swagger): http://localhost:8000/docs
- Health check: http://localhost:8000/api/health

### Environment variables (`backend/.env`)

| Variable           | Default                                                                   | Purpose                             |
| ------------------ | ------------------------------------------------------------------------- | ----------------------------------- |
| `DATABASE_URL`     | `postgresql+psycopg://taskmanager:taskmanager@localhost:5432/taskmanager` | SQLAlchemy connection URL           |
| `CORS_ORIGINS`     | `http://localhost:5173`                                                   | Comma-separated allowed origins     |
| `SEED_SAMPLE_DATA` | `true`                                                                    | Insert sample data on first startup |

### Database migrations

Schema changes are managed with **Alembic** (`backend/alembic/versions/`). On startup the backend runs `alembic upgrade head` automatically. A PostgreSQL advisory lock makes sure only one worker runs migrations at a time. A database created before Alembic was added (by the original `create_all`) is adopted as-is by the idempotent baseline revision, so no data is lost.

Manual usage (from `backend/` with the venv active):
```bash
alembic upgrade head                                   # apply migrations
alembic current                                        # show current revision
alembic revision --autogenerate -m "describe change"   # create a new migration after editing models
alembic downgrade -1                                   # roll back one revision
```

### Running tests
```bash
cd backend
pip install -r requirements-dev.txt
psql -d postgres -c "CREATE DATABASE taskmanager_test OWNER taskmanager;"   # one-time
pytest                     # unit + integration
pytest tests/unit          # unit tests only (no database needed)
```
Integration tests use `TEST_DATABASE_URL` (default `postgresql+psycopg://taskmanager:taskmanager@localhost:5432/taskmanager_test`). They drop and rebuild that database's schema through the migrations. Tests refuse to run against a database whose name doesn't end in `_test`. If the test database is unreachable, integration tests are skipped.

## 3. Frontend

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (proxies /api to http://localhost:8000)
npm run build      # type-check + production build in frontend/dist
npm test           # Vitest unit/component tests
```
To point the dev proxy at a different backend: `API_PROXY_TARGET=http://localhost:8001 npm run dev`.

For a production build served separately from the API, set `VITE_API_URL` (see `frontend/.env.example`) and add the frontend's origin to the backend's `CORS_ORIGINS`.

## Sample data

On first startup the backend inserts **12 tasks** covering every status (To Do, In Progress, In Review, Done) and priority (Low, Medium, High, Critical), with due dates relative to the seeding day so some are overdue or due soon. It also inserts **5 team members**, and assigns 9 of the tasks to active members (3 are left unassigned).

Seeding runs once only. Each applied seed set is recorded in the `seed_markers` table, so restarts never insert duplicates or bring back sample tasks you deleted. A PostgreSQL advisory lock keeps multiple workers starting at the same time from seeding twice. To reseed from scratch:

```sql
TRUNCATE tasks, team_members, seed_markers RESTART IDENTITY CASCADE;
```

## REST API

| Method | Path | Description |
|---|---|---|
| GET | `/api/tasks` | List tasks. Query: `status`, `priority`, `search`, `assignee_id` (tasks of one member), `unassigned=true` (tasks with no assignee; can't be combined with `assignee_id`), `sort_by` (`created_at`, `updated_at`, `due_date`, `title`, `priority`, `status`), `sort_dir` (`asc`/`desc`), `page`, `page_size` (≤100) |
| GET | `/api/tasks/stats` | Dashboard statistics (including `unassigned_open`) |
| GET | `/api/tasks/{id}` | Task details |
| POST | `/api/tasks` | Create task → `201`. Optional `assignee_id` |
| PATCH | `/api/tasks/{id}` | Partial update. `assignee_id: <id>` reassigns, `assignee_id: null` unassigns, omitted leaves it unchanged |
| DELETE | `/api/tasks/{id}` | Delete → `204` |
| PUT | `/api/tasks/{id}/assignee` | Assign or reassign. Body `{"member_id": 2}` → updated task |
| DELETE | `/api/tasks/{id}/assignee` | Unassign → updated task (safe to repeat) |
| GET | `/api/team-members` | List team members (`search` optional) |
| GET | `/api/team-members/{id}` | Team member details |
| GET | `/api/health` | API + DB health |

Every task response includes `assignee_id` and an `assignee` summary (`id`, `full_name`, `role`, `is_active`), or `null` when unassigned.

**Validation (DTOs):** `title` is required, whitespace-trimmed, and 3–200 characters. `description` is at most 5000 characters, and blank becomes `null`. `status` and `priority` must be valid enum values. `due_date` must be an ISO date (`YYYY-MM-DD`). Unknown fields are rejected, and `title`, `status`, and `priority` can't be set to `null` on update. `assignee_id` and `member_id` must be positive integers that refer to an existing, **active** team member. Re-sending a task's current assignee is allowed even if they've since become inactive. Validation errors return `422` with per-field details, which the UI shows next to the matching inputs. Missing resources return `404`.
