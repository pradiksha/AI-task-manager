from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr


class TeamMemberResponseDTO(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    full_name: str
    email: EmailStr
    role: str
    department: str
    phone: str | None
    joined_on: date | None
    is_active: bool
    created_at: datetime
