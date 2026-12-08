"""Baseline schema: team_members, tasks, seed_markers.

Written to be idempotent so it can adopt databases created before Alembic was
introduced (via ``Base.metadata.create_all``) as well as build a fresh database.

Revision ID: 0001_baseline
Revises:
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0001_baseline"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

task_status = postgresql.ENUM("TODO", "IN_PROGRESS", "IN_REVIEW", "DONE", name="task_status", create_type=False)
task_priority = postgresql.ENUM("LOW", "MEDIUM", "HIGH", "CRITICAL", name="task_priority", create_type=False)


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)

    task_status.create(bind, checkfirst=True)
    task_priority.create(bind, checkfirst=True)

    if not inspector.has_table("team_members"):
        op.create_table(
            "team_members",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("full_name", sa.String(120), nullable=False),
            sa.Column("email", sa.String(255), nullable=False, unique=True),
            sa.Column("role", sa.String(100), nullable=False),
            sa.Column("department", sa.String(100), nullable=False),
            sa.Column("phone", sa.String(30), nullable=True),
            sa.Column("joined_on", sa.Date(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )

    if not inspector.has_table("tasks"):
        op.create_table(
            "tasks",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("title", sa.String(200), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("status", task_status, nullable=False),
            sa.Column("priority", task_priority, nullable=False),
            sa.Column("due_date", sa.Date(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )
        op.create_index("ix_tasks_status", "tasks", ["status"])
        op.create_index("ix_tasks_priority", "tasks", ["priority"])

    if not inspector.has_table("seed_markers"):
        op.create_table(
            "seed_markers",
            sa.Column("key", sa.String(100), primary_key=True),
            sa.Column("applied_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        )


def downgrade() -> None:
    op.drop_table("seed_markers")
    op.drop_index("ix_tasks_priority", table_name="tasks")
    op.drop_index("ix_tasks_status", table_name="tasks")
    op.drop_table("tasks")
    op.drop_table("team_members")
    task_priority.drop(op.get_bind(), checkfirst=True)
    task_status.drop(op.get_bind(), checkfirst=True)
