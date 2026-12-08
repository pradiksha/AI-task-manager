from typing import Annotated

from fastapi import Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.repositories.task_repository import TaskRepository
from app.repositories.team_member_repository import TeamMemberRepository
from app.services.task_service import TaskService
from app.services.team_member_service import TeamMemberService

DbSession = Annotated[Session, Depends(get_db)]


def get_task_service(db: DbSession) -> TaskService:
    return TaskService(TaskRepository(db), TeamMemberRepository(db))


def get_team_member_service(db: DbSession) -> TeamMemberService:
    return TeamMemberService(TeamMemberRepository(db))
