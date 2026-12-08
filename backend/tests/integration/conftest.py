"""Integration fixtures: a real PostgreSQL test database, migrated from scratch via Alembic."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import OperationalError

from app.db.session import SessionLocal, engine
from app.models import TeamMember

pytestmark = pytest.mark.integration


@pytest.fixture(scope="session")
def client():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except OperationalError as exc:  # pragma: no cover - environment dependent
        pytest.skip(f"Test database unavailable ({exc.orig}). Create it: see README 'Running tests'.")

    # Start from an empty schema so the full migration chain is exercised every run.
    with engine.begin() as conn:
        conn.execute(text("DROP TABLE IF EXISTS tasks, team_members, seed_markers, alembic_version CASCADE"))
        conn.execute(text("DROP TYPE IF EXISTS task_status, task_priority"))

    from app.main import app

    with TestClient(app) as test_client:  # runs lifespan -> migrations
        yield test_client


@pytest.fixture(autouse=True)
def clean_tables(client):
    with engine.begin() as conn:
        conn.execute(text("TRUNCATE tasks, team_members, seed_markers RESTART IDENTITY CASCADE"))
    yield


@pytest.fixture
def db():
    with SessionLocal() as session:
        yield session


@pytest.fixture
def members(db):
    """Two active members and one inactive member (no member-create API exists)."""
    rows = [
        TeamMember(full_name="Ada Lovelace", email="ada@example.com", role="Engineer", department="Eng", is_active=True),
        TeamMember(full_name="Alan Turing", email="alan@example.com", role="Engineer", department="Eng", is_active=True),
        TeamMember(full_name="Grace Hopper", email="grace@example.com", role="QA", department="QA", is_active=False),
    ]
    db.add_all(rows)
    db.commit()
    return {m.full_name.split()[0].lower(): m.id for m in rows}
