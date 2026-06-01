from sqlalchemy import Column, String, Text, Boolean, DateTime, Enum, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class Goal(Base):
    __tablename__ = "goals"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, index=True, nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    category = Column(Enum("fitness", "study", "work", "creation", "reading", name="goal_category"), default="study")
    intensity = Column(Enum("easy", "medium", "hard", name="intensity_level"), default="medium")
    color = Column(String(7), default="#4CAF50")
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=False)
    working_days = Column(JSON, default=[1, 2, 3, 4, 5])
    custom_rewards = Column(JSON, default=[])
    is_shared = Column(Boolean, default=False)
    status = Column(Enum("planning", "active", "completed", "paused", name="goal_status"), default="planning")
    progress = Column(String(20), default="0%")
    created_at = Column(DateTime, default=datetime.utcnow)
