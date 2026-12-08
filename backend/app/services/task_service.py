from datetime import date, timedelta

from app.core.exceptions import NotFoundError
from app.models import Task, TaskPriority, TaskStatus
from app.repositories.task_repository import TaskRepository
from app.schemas.common import PaginatedResponse
from app.schemas.task import TaskCreateDTO, TaskResponseDTO, TaskStatsDTO, TaskUpdateDTO


class TaskService:
    def __init__(self, repository: TaskRepository):
        self.repository = repository

    def list_tasks(
        self,
        *,
        status: TaskStatus | None,
        priority: TaskPriority | None,
        search: str | None,
        sort_by: str,
        sort_dir: str,
        page: int,
        page_size: int,
    ) -> PaginatedResponse[TaskResponseDTO]:
        items, total = self.repository.list(
            status=status,
            priority=priority,
            search=search.strip() if search else None,
            sort_by=sort_by,
            sort_dir=sort_dir,
            offset=(page - 1) * page_size,
            limit=page_size,
        )
        return PaginatedResponse[TaskResponseDTO](
            items=[TaskResponseDTO.model_validate(t) for t in items],
            total=total,
            page=page,
            page_size=page_size,
        )

    def get_task(self, task_id: int) -> TaskResponseDTO:
        return TaskResponseDTO.model_validate(self._get_or_raise(task_id))

    def create_task(self, dto: TaskCreateDTO) -> TaskResponseDTO:
        task = Task(**dto.model_dump())
        return TaskResponseDTO.model_validate(self.repository.add(task))

    def update_task(self, task_id: int, dto: TaskUpdateDTO) -> TaskResponseDTO:
        task = self._get_or_raise(task_id)
        for field, value in dto.model_dump(exclude_unset=True).items():
            setattr(task, field, value)
        return TaskResponseDTO.model_validate(self.repository.save(task))

    def delete_task(self, task_id: int) -> None:
        self.repository.delete(self._get_or_raise(task_id))

    def get_stats(self, today: date | None = None) -> TaskStatsDTO:
        today = today or date.today()
        by_status_raw = self.repository.count_by_status()
        by_priority_raw = self.repository.count_by_priority()
        by_status = {s: by_status_raw.get(s, 0) for s in TaskStatus}
        by_priority = {p: by_priority_raw.get(p, 0) for p in TaskPriority}
        total = sum(by_status.values())
        done = by_status[TaskStatus.DONE]
        return TaskStatsDTO(
            total=total,
            by_status=by_status,
            by_priority=by_priority,
            overdue=self.repository.count_overdue(today),
            due_this_week=self.repository.count_due_between(today, today + timedelta(days=7)),
            completion_rate=round(done / total * 100, 1) if total else 0.0,
        )

    def _get_or_raise(self, task_id: int) -> Task:
        task = self.repository.get(task_id)
        if task is None:
            raise NotFoundError("Task", task_id)
        return task
