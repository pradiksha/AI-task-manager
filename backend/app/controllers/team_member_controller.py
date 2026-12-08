from typing import Annotated

from fastapi import APIRouter, Depends, Path, Query

from app.core.dependencies import get_team_member_service
from app.schemas.common import ErrorResponse
from app.schemas.team_member import TeamMemberResponseDTO
from app.services.team_member_service import TeamMemberService

router = APIRouter(prefix="/api/team-members", tags=["Team Members"])

Service = Annotated[TeamMemberService, Depends(get_team_member_service)]


@router.get("", response_model=list[TeamMemberResponseDTO])
def list_team_members(service: Service, search: Annotated[str | None, Query(max_length=100)] = None):
    return service.list_members(search)


@router.get("/{member_id}", response_model=TeamMemberResponseDTO, responses={404: {"model": ErrorResponse}})
def get_team_member(member_id: Annotated[int, Path(ge=1)], service: Service):
    return service.get_member(member_id)
