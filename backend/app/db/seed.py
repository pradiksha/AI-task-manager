"""Idempotent sample-data seeding.

Each seed set is recorded in the ``seed_markers`` table once applied, so restarting the
server never inserts duplicates (and tasks a user deleted are not resurrected). A
PostgreSQL transaction-level advisory lock serialises concurrent startups (e.g. several
uvicorn workers) so only one of them performs the insert.
"""

import logging
from datetime import date, timedelta

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from app.models import SeedMarker, Task, TaskPriority, TaskStatus, TeamMember

logger = logging.getLogger(__name__)

SEED_LOCK_ID = 724_311_001
TASKS_SEED_KEY = "sample_tasks_v1"
MEMBERS_SEED_KEY = "sample_team_members_v1"
ASSIGNMENTS_SEED_KEY = "sample_assignments_v1"

S, P = TaskStatus, TaskPriority

# (title, description, status, priority, due-date offset in days from seeding day, or None)
SAMPLE_TASKS: list[tuple[str, str, TaskStatus, TaskPriority, int | None]] = [
    ("Set up CI/CD pipeline", "Configure GitHub Actions to run lint, tests and build on every pull request, and deploy main to staging.", S.DONE, P.HIGH, -10),
    ("Design database schema", "Model tasks and team members in PostgreSQL, including indexes for status and priority filtering.", S.DONE, P.CRITICAL, -14),
    ("Implement authentication flow", "Add email/password login with JWT access and refresh tokens. Include rate limiting on the login endpoint.", S.IN_PROGRESS, P.CRITICAL, 3),
    ("Build dashboard statistics widgets", "Show totals by status and priority, overdue count and completion rate on the dashboard.", S.IN_REVIEW, P.HIGH, 2),
    ("Write API documentation", "Document all REST endpoints with request/response examples and error codes.", S.TODO, P.MEDIUM, 12),
    ("Fix pagination bug on task list", "Page 2 occasionally repeats the last item of page 1 when tasks share the same created_at timestamp.", S.IN_PROGRESS, P.HIGH, -2),
    ("Add dark mode support", "Introduce a theme toggle and make sure all components meet WCAG AA contrast in both themes.", S.TODO, P.LOW, 30),
    ("Optimize slow dashboard query", "Stats endpoint takes >800ms on large datasets. Investigate with EXPLAIN ANALYZE and add indexes.", S.TODO, P.HIGH, 5),
    ("Upgrade frontend dependencies", "Bump React, Vite and Tailwind to latest minor versions and resolve any breaking changes.", S.IN_REVIEW, P.MEDIUM, 6),
    ("Conduct accessibility audit", "Run axe and manual keyboard-only checks across all pages; file issues for any violations found.", S.TODO, P.MEDIUM, -4),
    ("Prepare Q1 release notes", "Summarise shipped features, fixes and known issues for the Q1 release announcement.", S.DONE, P.LOW, -1),
    ("Configure database backups", "Schedule nightly pg_dump backups with 30-day retention and test a full restore.", S.TODO, P.CRITICAL, 1),
]

SAMPLE_TEAM_MEMBERS: list[dict] = [
    {"full_name": "Aisha Raman", "email": "aisha.raman@example.com", "role": "Engineering Manager", "department": "Engineering", "phone": "+1 555-0101", "joined_on": date(2021, 3, 15), "is_active": True},
    {"full_name": "Daniel Okafor", "email": "daniel.okafor@example.com", "role": "Senior Backend Engineer", "department": "Engineering", "phone": "+1 555-0102", "joined_on": date(2022, 1, 10), "is_active": True},
    {"full_name": "Mei Lin", "email": "mei.lin@example.com", "role": "Frontend Engineer", "department": "Engineering", "phone": "+1 555-0103", "joined_on": date(2023, 6, 1), "is_active": True},
    {"full_name": "Carlos Mendez", "email": "carlos.mendez@example.com", "role": "Product Designer", "department": "Design", "phone": "+1 555-0104", "joined_on": date(2022, 9, 19), "is_active": True},
    {"full_name": "Sofia Novak", "email": "sofia.novak@example.com", "role": "QA Engineer", "department": "Quality Assurance", "phone": None, "joined_on": date(2024, 2, 5), "is_active": False},
]


# Task title -> member email. Three sample tasks are intentionally left unassigned
# ("Write API documentation", "Configure database backups", "Conduct accessibility audit").
SAMPLE_ASSIGNMENTS: dict[str, str] = {
    "Set up CI/CD pipeline": "daniel.okafor@example.com",
    "Design database schema": "daniel.okafor@example.com",
    "Implement authentication flow": "daniel.okafor@example.com",
    "Build dashboard statistics widgets": "mei.lin@example.com",
    "Fix pagination bug on task list": "mei.lin@example.com",
    "Optimize slow dashboard query": "aisha.raman@example.com",
    "Upgrade frontend dependencies": "mei.lin@example.com",
    "Prepare Q1 release notes": "aisha.raman@example.com",
    "Add dark mode support": "carlos.mendez@example.com",
}


def _already_applied(db: Session, key: str) -> bool:
    return db.scalar(select(SeedMarker.key).where(SeedMarker.key == key)) is not None


def seed_sample_data(db: Session) -> None:
    db.execute(text("SELECT pg_advisory_xact_lock(:id)"), {"id": SEED_LOCK_ID})

    if not _already_applied(db, TASKS_SEED_KEY):
        today = date.today()
        for title, description, status, priority, offset in SAMPLE_TASKS:
            db.add(
                Task(
                    title=title,
                    description=description,
                    status=status,
                    priority=priority,
                    due_date=today + timedelta(days=offset) if offset is not None else None,
                )
            )
        db.add(SeedMarker(key=TASKS_SEED_KEY))
        logger.info("Seeded %d sample tasks", len(SAMPLE_TASKS))

    if not _already_applied(db, MEMBERS_SEED_KEY):
        existing = set(db.scalars(select(TeamMember.email)))
        new = [m for m in SAMPLE_TEAM_MEMBERS if m["email"] not in existing]
        db.add_all(TeamMember(**m) for m in new)
        db.add(SeedMarker(key=MEMBERS_SEED_KEY))
        logger.info("Seeded %d sample team members", len(new))

    if not _already_applied(db, ASSIGNMENTS_SEED_KEY):
        db.flush()  # make tasks/members inserted above visible to the queries below
        applied = _seed_sample_assignments(db)
        db.add(SeedMarker(key=ASSIGNMENTS_SEED_KEY))
        logger.info("Seeded %d sample task assignments", applied)

    db.commit()  # also releases the advisory lock


def _seed_sample_assignments(db: Session) -> int:
    """Assign sample tasks to active sample members.

    Only touches tasks that still exist and are currently unassigned, so it never
    overrides a user's choice. Runs once (guarded by its seed marker).
    """
    members = {m.email: m for m in db.scalars(select(TeamMember).where(TeamMember.is_active.is_(True)))}
    applied = 0
    for title, email in SAMPLE_ASSIGNMENTS.items():
        member = members.get(email)
        task = db.scalars(
            select(Task).where(Task.title == title, Task.assignee_id.is_(None)).order_by(Task.id).limit(1)
        ).first()
        if member and task:
            task.assignee = member
            applied += 1
    return applied
