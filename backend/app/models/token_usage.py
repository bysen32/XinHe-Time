from sqlalchemy import Column, String, Integer, DateTime, Float
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class TokenUsage(Base):
    __tablename__ = "token_usage"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, nullable=False, index=True)
    date = Column(DateTime, nullable=False)
    input_tokens = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    total_tokens = Column(Integer, default=0)
    api_calls = Column(Integer, default=0)
    purpose = Column(String(50), default="other")
    estimated_cost = Column(Float, default=0.0)
    created_at = Column(DateTime, default=datetime.utcnow)
