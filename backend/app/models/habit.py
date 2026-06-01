"""用户习惯模型 - 从完成任务中学习时间规律"""

import uuid
from datetime import datetime
from sqlalchemy import Column, String, Integer, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.database import Base
from app.guid import GUID


class UserHabit(Base):
    """用户习惯：从完成的任务中学习到的时间模式"""
    __tablename__ = "user_habits"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    goal_id = Column(String(36), ForeignKey("goals.id", ondelete="SET NULL"), nullable=True)
    keyword = Column(String(100), nullable=False, index=True)       # 关键词（如 "健身", "午饭"）
    category = Column(String(50), default="other")                   # 目标类别

    # 习得的规律
    typical_hour = Column(Integer, nullable=False)                   # 习惯开始小时
    typical_minute = Column(Integer, nullable=False)                 # 习惯开始分钟
    typical_duration_min = Column(Integer, default=30)               # 习惯时长

    # 置信度
    confidence = Column(Float, default=0.0)                          # 0.0 ~ 1.0
    sample_count = Column(Integer, default=0)                        # 样本数量
    last_used = Column(DateTime, nullable=True)

    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())

    user = relationship("User", backref="habits")
