from sqlalchemy import Column, String, Text, Boolean, DateTime, Enum, JSON, Float, Integer
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class SharedPlan(Base):
    __tablename__ = "shared_plans"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, nullable=False)
    goal_id = Column(GUID, nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(String(50))
    intensity = Column(String(20))
    week_template = Column(JSON)
    expected_rewards = Column(JSON)
    tags = Column(JSON, default=[])
    likes_count = Column(Integer, default=0)
    rating_avg = Column(Float, default=0.0)
    rating_count = Column(Integer, default=0)
    copies_count = Column(Integer, default=0)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
