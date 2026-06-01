from sqlalchemy import Column, String, Boolean, DateTime
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class AdminUser(Base):
    __tablename__ = "admin_users"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    username = Column(String(100), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="admin")
    last_login = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
