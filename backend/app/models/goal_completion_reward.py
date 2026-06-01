from sqlalchemy import Column, Integer, Float, DateTime, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class GoalCompletionReward(Base):
    __tablename__ = "goal_completion_rewards"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    goal_id = Column(GUID, nullable=False)
    user_id = Column(GUID, nullable=False)
    strength = Column(Integer, default=0)
    charm = Column(Integer, default=0)
    vitality = Column(Integer, default=0)
    knowledge = Column(Integer, default=0)
    endurance = Column(Integer, default=0)
    wisdom = Column(Integer, default=0)
    custom_rewards = Column(JSON, default=[])
    bonus_multiplier = Column(Float, default=1.0)
    created_at = Column(DateTime, default=datetime.utcnow)
