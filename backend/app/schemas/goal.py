from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, date, time


class GoalCreate(BaseModel):
    title: str
    description: Optional[str] = None
    category: str = "study"
    intensity: str = "medium"
    color: str = "#4CAF50"
    start_date: date
    end_date: date
    working_days: List[int] = [1, 2, 3, 4, 5]
    custom_rewards: List[dict] = []


class GoalResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    category: str
    intensity: str
    color: str
    start_date: date
    end_date: date
    working_days: List[int]
    custom_rewards: List[dict]
    status: str
    progress: str
    created_at: Optional[datetime] = None

    @classmethod
    def model_validate(cls, obj):
        return cls(
            id=str(obj.id),
            title=obj.title,
            description=obj.description,
            category=obj.category,
            intensity=obj.intensity,
            color=obj.color,
            start_date=obj.start_date,
            end_date=obj.end_date,
            working_days=obj.working_days,
            custom_rewards=obj.custom_rewards or [],
            status=obj.status,
            progress=obj.progress,
            created_at=obj.created_at,
        )


class TaskCreate(BaseModel):
    goal_id: str
    title: str
    description: Optional[str] = None
    date: date
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    duration_min: int = 30


class TaskUpdate(BaseModel):
    title: Optional[str] = None
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    status: Optional[str] = None
    sort_order: Optional[int] = None
    date: Optional[date] = None  # 拖拽修改日期
    duration_min: Optional[int] = None  # 拖拽修改时长


class RewardDetail(BaseModel):
    strength: int = 0
    charm: int = 0
    vitality: int = 0
    knowledge: int = 0
    endurance: int = 0
    wisdom: int = 0
    total_points: int = 0


class TaskResponse(BaseModel):
    id: str
    goal_id: str
    user_id: str
    title: str
    description: Optional[str] = None
    date: date
    start_time: Optional[time] = None
    end_time: Optional[time] = None
    duration_min: int
    status: str
    sort_order: int
    reward_details: Optional[RewardDetail] = None

    @classmethod
    def model_validate(cls, obj, reward_db=None):
        result = cls(
            id=str(obj.id),
            goal_id=str(obj.goal_id),
            user_id=str(obj.user_id),
            title=obj.title,
            description=obj.description,
            date=obj.date,
            start_time=obj.start_time,
            end_time=obj.end_time,
            duration_min=obj.duration_min,
            status=obj.status,
            sort_order=obj.sort_order,
        )
        # 如果传入了 reward_db（TaskReward 对象），附加奖励信息
        if reward_db:
            result.reward_details = RewardDetail(
                strength=reward_db.strength or 0,
                charm=reward_db.charm or 0,
                vitality=reward_db.vitality or 0,
                knowledge=reward_db.knowledge or 0,
                endurance=reward_db.endurance or 0,
                wisdom=reward_db.wisdom or 0,
                total_points=reward_db.total_points or 0,
            )
        return result


class ChatMessage(BaseModel):
    message: str
    goal_id: Optional[str] = None
    date_from: Optional[str] = None  # 日期范围起始，如 "2026-06-01"
    date_to: Optional[str] = None    # 日期范围结束，如 "2026-06-30"
    daily_minutes: Optional[int] = 60  # 每日投入分钟数


class PreviewTask(BaseModel):
    """预览任务对象"""
    title: str
    description: Optional[str] = None
    duration_min: int = 30
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    date: Optional[str] = None  # 单日生成不用带，批量生成使用


class ConfirmTasksRequest(BaseModel):
    """确认创建任务的请求"""
    goal_id: str
    tasks: List[PreviewTask]
    date: Optional[str] = None  # 单日模式的日期


class TaskTreeNode(BaseModel):
    """任务树节点 - 支持递归结构"""
    key: str
    title: str
    type: str  # "goal" | "group" | "task"
    children: List["TaskTreeNode"] = []
    # task-specific fields
    task_id: Optional[str] = None
    status: Optional[str] = None
    date: Optional[str] = None
    start_time: Optional[str] = None
    end_time: Optional[str] = None
    duration_min: Optional[int] = None
    category: Optional[str] = None
    color: Optional[str] = None
    progress: Optional[str] = None
    count: Optional[int] = None  # group 节点下的任务数量
    done_count: Optional[int] = None  # 已完成数量

TaskTreeNode.model_rebuild()
