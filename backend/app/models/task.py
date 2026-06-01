from sqlalchemy import Column, String, Integer, DateTime, Enum, Time, Date
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class Task(Base):
    __tablename__ = "tasks"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    goal_id = Column(GUID, index=True, nullable=False)
    user_id = Column(GUID, index=True, nullable=False)
    title = Column(String(200), nullable=False)
    description = Column(String(500), nullable=True)
    date = Column(Date, nullable=False)
    start_time = Column(Time, nullable=True)
    end_time = Column(Time, nullable=True)
    duration_min = Column(Integer, default=30)
    status = Column(Enum("pending", "in_progress", "done", "skipped", name="task_status"), default="pending")
    sort_order = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)
