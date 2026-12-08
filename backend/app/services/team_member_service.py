from app.core.exceptions import NotFoundError
from app.repositories.team_member_repository import TeamMemberRepository
from app.schemas.team_member import TeamMemberResponseDTO


class TeamMemberService:
    def __init__(self, repository: TeamMemberRepository):
        self.repository = repository

    def list_members(self, search: str | None = None) -> list[TeamMemberResponseDTO]:
        members = self.repository.list(search.strip() if search else None)
        return [TeamMemberResponseDTO.model_validate(m) for m in members]

    def get_member(self, member_id: int) -> TeamMemberResponseDTO:
        member = self.repository.get(member_id)
        if member is None:
            raise NotFoundError("Team member", member_id)
        return TeamMemberResponseDTO.model_validate(member)
