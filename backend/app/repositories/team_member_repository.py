from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import TeamMember


class TeamMemberRepository:
    def __init__(self, db: Session):
        self.db = db

    def list(self, search: str | None = None) -> list[TeamMember]:
        stmt = select(TeamMember)
        if search:
            pattern = f"%{search}%"
            stmt = stmt.where(
                or_(
                    TeamMember.full_name.ilike(pattern),
                    TeamMember.role.ilike(pattern),
                    TeamMember.department.ilike(pattern),
                    TeamMember.email.ilike(pattern),
                )
            )
        return list(self.db.scalars(stmt.order_by(TeamMember.full_name)))

    def get(self, member_id: int) -> TeamMember | None:
        return self.db.get(TeamMember, member_id)

    def count(self) -> int:
        return self.db.scalar(select(func.count(TeamMember.id))) or 0

    def count_active(self) -> int:
        return self.db.scalar(select(func.count(TeamMember.id)).where(TeamMember.is_active.is_(True))) or 0
