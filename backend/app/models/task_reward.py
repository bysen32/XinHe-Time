from sqlalchemy import Column, Integer, Text, DateTime, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class TaskReward(Base):
    __tablename__ = "task_rewards"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    task_id = Column(GUID, nullable=False)
    user_id = Column(GUID, nullable=False)
    goal_id = Column(GUID, nullable=False)
    strength = Column(Integer, default=0)
    charm = Column(Integer, default=0)
    vitality = Column(Integer, default=0)
    knowledge = Column(Integer, default=0)
    endurance = Column(Integer, default=0)
    wisdom = Column(Integer, default=0)
    custom_rewards = Column(JSON, default=[])
    total_points = Column(Integer, default=0)
    custom_total = Column(Integer, default=0)
    ai_reasoning = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
