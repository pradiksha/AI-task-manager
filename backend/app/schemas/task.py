from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.models.enums import TaskPriority, TaskStatus
from app.schemas.team_member import AssigneeSummaryDTO


def _clean_title(value: str) -> str:
    value = value.strip()
    if not value:
        raise ValueError("Title must not be blank")
    return value


def _clean_description(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    return value or None


class TaskCreateDTO(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(..., min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus = TaskStatus.TODO
    priority: TaskPriority = TaskPriority.MEDIUM
    due_date: date | None = None
    assignee_id: int | None = Field(default=None, ge=1, description="Team member ID, or null for unassigned")

    _title = field_validator("title")(_clean_title)
    _description = field_validator("description")(_clean_description)


class TaskUpdateDTO(BaseModel):
    """Partial update: only provided fields are changed.

    ``assignee_id: null`` explicitly unassigns the task; omitting it leaves the assignee unchanged.
    """

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    status: TaskStatus | None = None
    priority: TaskPriority | None = None
    due_date: date | None = None
    assignee_id: int | None = Field(default=None, ge=1)

    @field_validator("title")
    @classmethod
    def _title(cls, v: str | None) -> str | None:
        return None if v is None else _clean_title(v)

    _description = field_validator("description")(_clean_description)

    @model_validator(mode="after")
    def _reject_null_required_fields(self) -> "TaskUpdateDTO":
        for name in ("title", "status", "priority"):
            if name in self.model_fields_set and getattr(self, name) is None:
                raise ValueError(f"'{name}' cannot be null")
        return self


class AssignTaskDTO(BaseModel):
    """Body for ``PUT /api/tasks/{id}/assignee``: assign or reassign a task."""

    model_config = ConfigDict(extra="forbid")

    member_id: int = Field(..., ge=1, description="ID of the team member to assign")


class TaskResponseDTO(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str | None
    status: TaskStatus
    priority: TaskPriority
    due_date: date | None
    assignee_id: int | None
    assignee: AssigneeSummaryDTO | None
    created_at: datetime
    updated_at: datetime


class TaskStatsDTO(BaseModel):
    total: int
    by_status: dict[TaskStatus, int]
    by_priority: dict[TaskPriority, int]
    overdue: int
    due_this_week: int
    completion_rate: float
    unassigned_open: int
