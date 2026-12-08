"""Sample-data seeding: counts, assignments, and idempotency across restarts."""

from sqlalchemy import func, select

from app.db.seed import SAMPLE_ASSIGNMENTS, seed_sample_data
from app.models import Task, TeamMember


def counts(db):
    return (
        db.scalar(select(func.count(Task.id))),
        db.scalar(select(func.count(TeamMember.id))),
        db.scalar(select(func.count(Task.id)).where(Task.assignee_id.is_not(None))),
    )


def test_seed_creates_sample_data_with_assignments(db):
    seed_sample_data(db)
    assert counts(db) == (12, 5, len(SAMPLE_ASSIGNMENTS))
    # Only active members get sample assignments
    inactive_assigned = db.scalar(
        select(func.count(Task.id)).join(Task.assignee).where(TeamMember.is_active.is_(False))
    )
    assert inactive_assigned == 0


def test_seed_is_idempotent_and_respects_user_changes(db):
    seed_sample_data(db)
    # User unassigns a seeded task and deletes another
    task = db.scalars(select(Task).where(Task.assignee_id.is_not(None)).limit(1)).one()
    task.assignee = None
    db.delete(db.scalars(select(Task).where(Task.title == "Write API documentation")).one())
    db.commit()

    seed_sample_data(db)  # simulated restart
    seed_sample_data(db)
    assert counts(db) == (11, 5, len(SAMPLE_ASSIGNMENTS) - 1)
