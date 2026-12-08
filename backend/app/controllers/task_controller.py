from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, status
from fastapi.exceptions import RequestValidationError

from app.core.dependencies import get_task_service
from app.models import TaskPriority, TaskStatus
from app.schemas.common import ErrorResponse, PaginatedResponse
from app.schemas.task import AssignTaskDTO, TaskCreateDTO, TaskResponseDTO, TaskStatsDTO, TaskUpdateDTO
from app.services.task_service import TaskService

router = APIRouter(prefix="/api/tasks", tags=["Tasks"])

Service = Annotated[TaskService, Depends(get_task_service)]
TaskId = Annotated[int, Path(ge=1, description="Task ID")]
NOT_FOUND = {404: {"model": ErrorResponse}}


@router.get("", response_model=PaginatedResponse[TaskResponseDTO])
def list_tasks(
    service: Service,
    status_filter: Annotated[TaskStatus | None, Query(alias="status")] = None,
    priority: TaskPriority | None = None,
    search: Annotated[str | None, Query(max_length=100)] = None,
    sort_by: Literal["created_at", "updated_at", "due_date", "title", "priority", "status"] = "created_at",
    sort_dir: Literal["asc", "desc"] = "desc",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    assignee_id: Annotated[int | None, Query(ge=1, description="Only tasks assigned to this member")] = None,
    unassigned: Annotated[bool, Query(description="Only tasks with no assignee")] = False,
):
    if assignee_id is not None and unassigned:
        raise RequestValidationError(
            [
                {
                    "type": "value_error",
                    "loc": ("query", "unassigned"),
                    "msg": "Use either 'assignee_id' or 'unassigned', not both",
                    "input": unassigned,
                }
            ]
        )
    return service.list_tasks(
        status=status_filter,
        priority=priority,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
        assignee_id=assignee_id,
        unassigned=unassigned,
    )


@router.get("/stats", response_model=TaskStatsDTO)
def get_task_stats(service: Service):
    return service.get_stats()


@router.get("/{task_id}", response_model=TaskResponseDTO, responses=NOT_FOUND)
def get_task(task_id: TaskId, service: Service):
    return service.get_task(task_id)


@router.post("", response_model=TaskResponseDTO, status_code=status.HTTP_201_CREATED)
def create_task(payload: TaskCreateDTO, service: Service):
    return service.create_task(payload)


@router.patch("/{task_id}", response_model=TaskResponseDTO, responses=NOT_FOUND)
def update_task(task_id: TaskId, payload: TaskUpdateDTO, service: Service):
    return service.update_task(task_id, payload)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT, responses=NOT_FOUND)
def delete_task(task_id: TaskId, service: Service) -> None:
    service.delete_task(task_id)


@router.put("/{task_id}/assignee", response_model=TaskResponseDTO, responses=NOT_FOUND)
def assign_task(task_id: TaskId, payload: AssignTaskDTO, service: Service):
    """Assign the task to a team member, replacing any current assignee."""
    return service.assign_task(task_id, payload.member_id)


@router.delete("/{task_id}/assignee", response_model=TaskResponseDTO, responses=NOT_FOUND)
def unassign_task(task_id: TaskId, service: Service):
    """Remove the task's assignee. Safe to call on an already-unassigned task."""
    return service.unassign_task(task_id)
