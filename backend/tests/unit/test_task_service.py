"""Unit tests for TaskService assignment logic, using in-memory fake repositories (no DB)."""

from datetime import date

import pytest
from pydantic import ValidationError

from app.core.exceptions import InvalidReferenceError, NotFoundError
from app.models import Task, TaskPriority, TaskStatus, TeamMember
from app.schemas.task import AssignTaskDTO, TaskCreateDTO, TaskUpdateDTO
from app.services.task_service import TaskService


class FakeTaskRepository:
    def __init__(self):
        self.tasks: dict[int, Task] = {}
        self._next_id = 1

    def _sync(self, task: Task) -> Task:
        # Emulate what flush/refresh does in the real DB: keep the FK column in step
        # with the relationship and fill server-side defaults.
        task.assignee_id = task.assignee.id if task.assignee is not None else None
        task.created_at = task.created_at or date(2026, 1, 1)
        task.updated_at = date(2026, 1, 2)
        return task

    def add(self, task: Task) -> Task:
        task.id = self._next_id
        self._next_id += 1
        self.tasks[task.id] = task
        return self._sync(task)

    def save(self, task: Task) -> Task:
        return self._sync(task)

    def get(self, task_id: int) -> Task | None:
        return self.tasks.get(task_id)

    def delete(self, task: Task) -> None:
        del self.tasks[task.id]


class FakeMemberRepository:
    def __init__(self, members: list[TeamMember]):
        self.members = {m.id: m for m in members}

    def get(self, member_id: int) -> TeamMember | None:
        return self.members.get(member_id)


def member(member_id: int, name: str, active: bool = True) -> TeamMember:
    return TeamMember(
        id=member_id, full_name=name, email=f"{member_id}@example.com", role="Engineer", department="Eng", is_active=active
    )


@pytest.fixture
def ada():
    return member(1, "Ada Lovelace")


@pytest.fixture
def alan():
    return member(2, "Alan Turing")


@pytest.fixture
def grace():
    return member(3, "Grace Hopper", active=False)


@pytest.fixture
def service(ada, alan, grace):
    return TaskService(FakeTaskRepository(), FakeMemberRepository([ada, alan, grace]))


def create(service: TaskService, **kwargs):
    return service.create_task(TaskCreateDTO(title="Write tests", **kwargs))


class TestCreate:
    def test_create_without_assignee_is_unassigned(self, service):
        task = create(service)
        assert task.assignee_id is None
        assert task.assignee is None

    def test_create_with_assignee(self, service):
        task = create(service, assignee_id=1)
        assert task.assignee_id == 1
        assert task.assignee.full_name == "Ada Lovelace"

    def test_create_with_unknown_assignee_rejected(self, service):
        with pytest.raises(InvalidReferenceError) as exc:
            create(service, assignee_id=99)
        assert exc.value.field == "assignee_id"
        assert "does not exist" in exc.value.message

    def test_create_with_inactive_assignee_rejected(self, service):
        with pytest.raises(InvalidReferenceError, match="inactive"):
            create(service, assignee_id=3)


class TestAssignChangeUnassign:
    def test_assign_then_change_then_unassign(self, service):
        task_id = create(service).id

        assert service.assign_task(task_id, 1).assignee.id == 1
        assert service.assign_task(task_id, 2).assignee.id == 2

        result = service.unassign_task(task_id)
        assert result.assignee_id is None and result.assignee is None

    def test_unassign_is_idempotent(self, service):
        task_id = create(service).id
        assert service.unassign_task(task_id).assignee is None
        assert service.unassign_task(task_id).assignee is None

    def test_assign_reports_member_id_field(self, service):
        task_id = create(service).id
        with pytest.raises(InvalidReferenceError) as exc:
            service.assign_task(task_id, 99)
        assert exc.value.field == "member_id"

    def test_assign_inactive_rejected(self, service):
        task_id = create(service).id
        with pytest.raises(InvalidReferenceError, match="Grace Hopper is inactive"):
            service.assign_task(task_id, 3)

    def test_assign_missing_task_raises_not_found(self, service):
        with pytest.raises(NotFoundError):
            service.assign_task(404, 1)
        with pytest.raises(NotFoundError):
            service.unassign_task(404)


class TestUpdate:
    def test_omitting_assignee_keeps_it(self, service):
        task_id = create(service, assignee_id=1).id
        result = service.update_task(task_id, TaskUpdateDTO(status=TaskStatus.DONE))
        assert result.status == TaskStatus.DONE
        assert result.assignee_id == 1

    def test_explicit_null_unassigns(self, service):
        task_id = create(service, assignee_id=1).id
        result = service.update_task(task_id, TaskUpdateDTO.model_validate({"assignee_id": None}))
        assert result.assignee_id is None

    def test_change_assignee_via_update(self, service):
        task_id = create(service, assignee_id=1).id
        assert service.update_task(task_id, TaskUpdateDTO(assignee_id=2)).assignee_id == 2

    def test_invalid_assignee_leaves_task_unchanged(self, service):
        task_id = create(service, assignee_id=1).id
        with pytest.raises(InvalidReferenceError):
            service.update_task(task_id, TaskUpdateDTO(title="Renamed", assignee_id=99))
        stored = service.get_task(task_id)
        assert stored.title == "Write tests"
        assert stored.assignee_id == 1

    def test_task_keeps_assignee_who_became_inactive(self, service, ada):
        task_id = create(service, assignee_id=1).id
        ada.is_active = False
        # Editing other fields, or re-sending the same assignee, must still work.
        result = service.update_task(task_id, TaskUpdateDTO(priority=TaskPriority.HIGH, assignee_id=1))
        assert result.assignee_id == 1
        assert result.assignee.is_active is False
        # ...but they can't be assigned to a *different* task.
        other_id = create(service).id
        with pytest.raises(InvalidReferenceError):
            service.assign_task(other_id, 1)


class TestDTOValidation:
    @pytest.mark.parametrize("value", [0, -1, "abc"])
    def test_assignee_id_must_be_positive_int(self, value):
        with pytest.raises(ValidationError):
            TaskCreateDTO(title="Valid title", assignee_id=value)
        with pytest.raises(ValidationError):
            TaskUpdateDTO(assignee_id=value)

    def test_assign_dto_requires_member_id(self):
        with pytest.raises(ValidationError):
            AssignTaskDTO.model_validate({})
        with pytest.raises(ValidationError):
            AssignTaskDTO.model_validate({"member_id": 1, "extra": True})

    def test_update_null_assignee_is_allowed_but_null_title_is_not(self):
        assert "assignee_id" in TaskUpdateDTO.model_validate({"assignee_id": None}).model_fields_set
        with pytest.raises(ValidationError):
            TaskUpdateDTO.model_validate({"title": None})
