from datetime import date

from sqlalchemy import Select, func, or_, select
from sqlalchemy.orm import Session

from app.models import Task, TaskPriority, TaskStatus

SORTABLE_FIELDS = {
    "created_at": Task.created_at,
    "updated_at": Task.updated_at,
    "due_date": Task.due_date,
    "title": Task.title,
    "priority": Task.priority,
    "status": Task.status,
}


class TaskRepository:
    def __init__(self, db: Session):
        self.db = db

    def _filtered(
        self,
        stmt: Select,
        status: TaskStatus | None,
        priority: TaskPriority | None,
        search: str | None,
        assignee_id: int | None = None,
        unassigned: bool = False,
    ) -> Select:
        if status:
            stmt = stmt.where(Task.status == status)
        if priority:
            stmt = stmt.where(Task.priority == priority)
        if assignee_id is not None:
            stmt = stmt.where(Task.assignee_id == assignee_id)
        if unassigned:
            stmt = stmt.where(Task.assignee_id.is_(None))
        if search:
            pattern = f"%{search}%"
            stmt = stmt.where(or_(Task.title.ilike(pattern), Task.description.ilike(pattern)))
        return stmt

    def list(
        self,
        *,
        status: TaskStatus | None,
        priority: TaskPriority | None,
        search: str | None,
        sort_by: str,
        sort_dir: str,
        offset: int,
        limit: int,
        assignee_id: int | None = None,
        unassigned: bool = False,
    ) -> tuple[list[Task], int]:
        filters = (status, priority, search, assignee_id, unassigned)
        total = self.db.scalar(self._filtered(select(func.count(Task.id)), *filters)) or 0
        column = SORTABLE_FIELDS[sort_by]
        order = column.desc().nulls_last() if sort_dir == "desc" else column.asc().nulls_last()
        stmt = self._filtered(select(Task), *filters).order_by(order, Task.id.desc())
        items = list(self.db.scalars(stmt.offset(offset).limit(limit)))
        return items, total

    def get(self, task_id: int) -> Task | None:
        return self.db.get(Task, task_id)

    def add(self, task: Task) -> Task:
        self.db.add(task)
        self.db.commit()
        self.db.refresh(task)
        return task

    def save(self, task: Task) -> Task:
        self.db.commit()
        self.db.refresh(task)
        return task

    def delete(self, task: Task) -> None:
        self.db.delete(task)
        self.db.commit()

    def count_by_status(self) -> dict[TaskStatus, int]:
        rows = self.db.execute(select(Task.status, func.count(Task.id)).group_by(Task.status)).all()
        return {s: c for s, c in rows}

    def count_by_priority(self) -> dict[TaskPriority, int]:
        rows = self.db.execute(select(Task.priority, func.count(Task.id)).group_by(Task.priority)).all()
        return {p: c for p, c in rows}

    def count_due_between(self, start: date, end: date, *, exclude_done: bool = True) -> int:
        stmt = select(func.count(Task.id)).where(Task.due_date >= start, Task.due_date <= end)
        if exclude_done:
            stmt = stmt.where(Task.status != TaskStatus.DONE)
        return self.db.scalar(stmt) or 0

    def count_overdue(self, today: date) -> int:
        stmt = select(func.count(Task.id)).where(Task.due_date < today, Task.status != TaskStatus.DONE)
        return self.db.scalar(stmt) or 0

    def count_unassigned_open(self) -> int:
        stmt = select(func.count(Task.id)).where(Task.assignee_id.is_(None), Task.status != TaskStatus.DONE)
        return self.db.scalar(stmt) or 0

