"""Add optional task assignee (tasks.assignee_id -> team_members.id).

Revision ID: 0002_task_assignee
Revises: 0001_baseline
Create Date: 2026-12-08
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0002_task_assignee"
down_revision: str | None = "0001_baseline"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("tasks", sa.Column("assignee_id", sa.Integer(), nullable=True))
    op.create_foreign_key(
        "fk_tasks_assignee_id_team_members",
        "tasks",
        "team_members",
        ["assignee_id"],
        ["id"],
        ondelete="SET NULL",
    )
    op.create_index("ix_tasks_assignee_id", "tasks", ["assignee_id"])


def downgrade() -> None:
    op.drop_index("ix_tasks_assignee_id", table_name="tasks")
    op.drop_constraint("fk_tasks_assignee_id_team_members", "tasks", type_="foreignkey")
    op.drop_column("tasks", "assignee_id")
