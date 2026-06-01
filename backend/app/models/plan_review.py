from sqlalchemy import Column, String, Text, Integer, DateTime
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class PlanReview(Base):
    __tablename__ = "plan_reviews"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    shared_plan_id = Column(GUID, nullable=False)
    user_id = Column(GUID, nullable=False)
    rating = Column(Integer, nullable=False)
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
