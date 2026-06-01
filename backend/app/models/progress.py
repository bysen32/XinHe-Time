from sqlalchemy import Column, Integer, DateTime, Date
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class ProgressLog(Base):
    __tablename__ = "progress_logs"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, nullable=False)
    goal_id = Column(GUID, nullable=False)
    date = Column(Date, nullable=False)
    tasks_completed = Column(Integer, default=0)
    tasks_total = Column(Integer, default=0)
    total_minutes = Column(Integer, default=0)
    streak_days = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
