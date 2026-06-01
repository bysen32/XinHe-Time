import uuid
from datetime import datetime
from sqlalchemy import Column, String, Boolean, DateTime, Integer
from app.guid import GUID
from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    username = Column(String(100), unique=True, index=True, nullable=True)
    email = Column(String(255), unique=True, nullable=True)
    password_hash = Column(String(255), nullable=True)
    avatar = Column(String(500), nullable=True)

    # 微信登录
    wechat_openid = Column(String(255), unique=True, nullable=True, index=True)
    wechat_unionid = Column(String(255), nullable=True)
    phone = Column(String(20), nullable=True)

    is_admin = Column(Boolean, default=False)
    is_active = Column(Boolean, default=True)
    last_login = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
