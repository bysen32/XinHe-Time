"""转职系统 - 6条职业线 × 8级 × 5星"""
from sqlalchemy import Column, String, Integer, Boolean, DateTime, Float, JSON
from app.guid import GUID
from app.database import Base
import uuid
from datetime import datetime


# ==================== 转职定义（常量） ====================

CAREER_LINES = {
    "warrior": {"name": "战士", "icon": "⚔️", "main_attr": "strength", "sub_attr": "endurance"},
    "mage": {"name": "法师", "icon": "🔮", "main_attr": "knowledge", "sub_attr": "wisdom"},
    "ranger": {"name": "游侠", "icon": "🏹", "main_attr": "endurance", "sub_attr": "strength"},
    "priest": {"name": "牧师", "icon": "✨", "main_attr": "wisdom", "sub_attr": "charm"},
    "merchant": {"name": "商人", "icon": "💰", "main_attr": "charm", "sub_attr": "knowledge"},
    "assassin": {"name": "刺客", "icon": "🗡️", "main_attr": "vitality", "sub_attr": "knowledge"},
}

# 每级所需累计属性点（8级）
LEVEL_THRESHOLDS = [0, 200, 500, 1000, 2000, 4000, 8000, 16000]

# 每级名称
LEVEL_NAMES = [
    "见习",     # Lv.0
    "初级",     # Lv.1
    "中级",     # Lv.2
    "高级",     # Lv.3
    "精英",     # Lv.4
    "大师",     # Lv.5
    "宗师",     # Lv.6
    "传说",     # Lv.7
]


class Career(Base):
    """用户转职进度"""
    __tablename__ = "careers"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, index=True, nullable=False)
    career_code = Column(String(20), nullable=False)  # warrior, mage, etc.
    
    # 当前等级和星级
    level = Column(Integer, default=0)       # 0-7
    stars = Column(Integer, default=0)       # 0-4 (5星显示为4, 升1级后重置)
    
    # 累计属性（仅统计该职业对应的主+副属性）
    main_attr_value = Column(Integer, default=0)
    sub_attr_value = Column(Integer, default=0)
    
    # 解锁状态
    unlocked = Column(Boolean, default=True)  # Lv.0默认解锁
    is_current = Column(Boolean, default=False)  # 当前激活的职业
    
    # 统计
    tasks_completed = Column(Integer, default=0)
    last_advanced_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class CareerMilestone(Base):
    """里程碑记录（用于前端展示历史晋升）"""
    __tablename__ = "career_milestones"

    id = Column(GUID, primary_key=True, default=uuid.uuid4)
    user_id = Column(GUID, nullable=False)
    career_code = Column(String(20), nullable=False)
    
    milestone_type = Column(String(10))  # "level_up" or "star_up"
    from_level = Column(Integer, default=0)
    to_level = Column(Integer, default=0)
    from_stars = Column(Integer, default=0)
    to_stars = Column(Integer, default=0)
    
    attr_at_time = Column(JSON, default={})  # 晋升时的属性快照
    created_at = Column(DateTime, default=datetime.utcnow)
