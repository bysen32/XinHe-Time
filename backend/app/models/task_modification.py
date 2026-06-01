# models/task_modification.py
from sqlalchemy import Column, String, Text, DateTime, Enum, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class TaskModification(Base):
    __tablename__ = "task_modifications"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    task_id = Column(GUID, nullable=False)
    user_id = Column(GUID, nullable=False)
    type = Column(Enum("content", "time", "intensity", "swap", name="modification_type"))
    original_data = Column(JSON)
    modified_data = Column(JSON)
    ai_reason = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
