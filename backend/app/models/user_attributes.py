from sqlalchemy import Column, Integer, DateTime, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class UserAttributes(Base):
    __tablename__ = "user_attributes"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, unique=True, nullable=False)
    strength = Column(Integer, default=0)
    charm = Column(Integer, default=0)
    vitality = Column(Integer, default=0)
    knowledge = Column(Integer, default=0)
    endurance = Column(Integer, default=0)
    wisdom = Column(Integer, default=0)
    custom_data = Column(JSON, default={})
    total_points = Column(Integer, default=0)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
