from datetime import date, timedelta

from app.core.exceptions import InvalidReferenceError, NotFoundError
from app.models import Task, TaskPriority, TaskStatus, TeamMember
from app.repositories.task_repository import TaskRepository
from app.repositories.team_member_repository import TeamMemberRepository
from app.schemas.common import PaginatedResponse
from app.schemas.task import TaskCreateDTO, TaskResponseDTO, TaskStatsDTO, TaskUpdateDTO

ASSIGNEE_FIELD = "assignee_id"


class TaskService:
    def __init__(self, repository: TaskRepository, member_repository: TeamMemberRepository):
        self.repository = repository
        self.member_repository = member_repository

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
        assignee_id: int | None = None,
        unassigned: bool = False,
    ) -> PaginatedResponse[TaskResponseDTO]:
        items, total = self.repository.list(
            status=status,
            priority=priority,
            search=search.strip() if search else None,
            sort_by=sort_by,
            sort_dir=sort_dir,
            offset=(page - 1) * page_size,
            limit=page_size,
            assignee_id=assignee_id,
            unassigned=unassigned,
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
        data = dto.model_dump(exclude={ASSIGNEE_FIELD})
        task = Task(**data)
        task.assignee = self._resolve_assignee(dto.assignee_id, current_id=None)
        return TaskResponseDTO.model_validate(self.repository.add(task))

    def update_task(self, task_id: int, dto: TaskUpdateDTO) -> TaskResponseDTO:
        task = self._get_or_raise(task_id)
        changes = dto.model_dump(exclude_unset=True)
        if ASSIGNEE_FIELD in changes:
            # Validate before touching any field so a bad assignee leaves the task unchanged.
            task_assignee = self._resolve_assignee(changes.pop(ASSIGNEE_FIELD), current_id=task.assignee_id)
            task.assignee = task_assignee
        for field, value in changes.items():
            setattr(task, field, value)
        return TaskResponseDTO.model_validate(self.repository.save(task))

    def assign_task(self, task_id: int, member_id: int) -> TaskResponseDTO:
        task = self._get_or_raise(task_id)
        task.assignee = self._resolve_assignee(member_id, current_id=task.assignee_id, field="member_id")
        return TaskResponseDTO.model_validate(self.repository.save(task))

    def unassign_task(self, task_id: int) -> TaskResponseDTO:
        """Remove the assignee. Idempotent: unassigning an unassigned task is a no-op."""
        task = self._get_or_raise(task_id)
        task.assignee = None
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
            unassigned_open=self.repository.count_unassigned_open(),
        )

    def _resolve_assignee(
        self, member_id: int | None, current_id: int | None, field: str = ASSIGNEE_FIELD
    ) -> TeamMember | None:
        """Validate a requested assignee.

        - ``None`` means unassigned.
        - The member must exist.
        - Inactive members can't be newly assigned, but a task already assigned to a member
          who later became inactive may keep them (e.g. when editing other fields).

        ``field`` names the request field reported in validation errors.
        """
        if member_id is None:
            return None
        member = self.member_repository.get(member_id)
        if member is None:
            raise InvalidReferenceError(field, f"Team member with id {member_id} does not exist")
        if not member.is_active and member.id != current_id:
            raise InvalidReferenceError(field, f"{member.full_name} is inactive and cannot be assigned")
        return member

    def _get_or_raise(self, task_id: int) -> Task:
        task = self.repository.get(task_id)
        if task is None:
            raise NotFoundError("Task", task_id)
        return task
