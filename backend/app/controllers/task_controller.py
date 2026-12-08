from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Path, Query, status

from app.core.dependencies import get_task_service
from app.models import TaskPriority, TaskStatus
from app.schemas.common import ErrorResponse, PaginatedResponse
from app.schemas.task import TaskCreateDTO, TaskResponseDTO, TaskStatsDTO, TaskUpdateDTO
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
):
    return service.list_tasks(
        status=status_filter,
        priority=priority,
        search=search,
        sort_by=sort_by,
        sort_dir=sort_dir,
        page=page,
        page_size=page_size,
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
