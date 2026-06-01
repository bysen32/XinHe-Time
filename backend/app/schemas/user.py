from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class UserCreate(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    wechat_openid: Optional[str] = None
    phone: Optional[str] = None


class UserLogin(BaseModel):
    email: Optional[str] = None
    password: Optional[str] = None
    wechat_openid: Optional[str] = None


class UserResponse(BaseModel):
    id: str
    username: Optional[str] = None
    email: Optional[str] = None
    avatar: Optional[str] = None
    is_admin: bool = False
    is_active: bool
    last_login: Optional[datetime] = None
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True

    @classmethod
    def model_validate(cls, obj):
        data = {
            "id": str(obj.id),
            "username": obj.username,
            "email": obj.email,
            "avatar": obj.avatar,
            "is_admin": obj.is_admin,
            "is_active": obj.is_active,
            "last_login": obj.last_login,
            "created_at": obj.created_at,
        }
        return cls(**data)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AdminUpdate(BaseModel):
    is_admin: bool
