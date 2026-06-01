from sqlalchemy import Column, DateTime, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class CopyRecord(Base):
    __tablename__ = "copy_records"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    shared_plan_id = Column(GUID, nullable=False)
    user_id = Column(GUID, nullable=False)
    target_goal_id = Column(GUID, nullable=False)
    adjustments = Column(JSON, default={})
    created_at = Column(DateTime, default=datetime.utcnow)
