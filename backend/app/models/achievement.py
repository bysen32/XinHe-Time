from sqlalchemy import Column, String, Boolean, DateTime, Enum, Integer
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


class Achievement(Base):
    __tablename__ = "achievements"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, nullable=False)
    class_code = Column(String(50), nullable=False)
    class_name = Column(String(100), nullable=False)
    tier = Column(Enum("basic", "advanced", "master", "legendary", "ultimate", name="class_tier"))
    icon = Column(String(50))
    main_attr1 = Column(String(20))
    main_attr2 = Column(String(20), nullable=True)
    req_value1 = Column(Integer)
    req_value2 = Column(Integer, default=0)
    req_value3 = Column(Integer, default=0)
    unlocked = Column(Boolean, default=False)
    is_current = Column(Boolean, default=False)
    unlocked_at = Column(DateTime, nullable=True)
