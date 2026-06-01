from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime


class SharePlanRequest(BaseModel):
    goal_id: str
    title: Optional[str] = None
    description: Optional[str] = None
    category: Optional[str] = None
    intensity: Optional[str] = None
    tags: List[str] = []


class PlanReviewRequest(BaseModel):
    rating: int  # 1-5
    comment: Optional[str] = None


class PlanReviewResponse(BaseModel):
    id: str
    username: str
    avatar: Optional[str] = None
    rating: int
    comment: Optional[str] = None
    created_at: datetime

    @classmethod
    def model_validate(cls, obj, username="匿名用户", avatar=None):
        return cls(
            id=str(obj.id),
            username=username,
            avatar=avatar,
            rating=obj.rating,
            comment=obj.comment,
            created_at=obj.created_at,
        )


class SharedPlanResponse(BaseModel):
    id: str
    user_id: str
    username: str
    avatar: Optional[str] = None
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    intensity: Optional[str] = None
    week_template: Optional[dict] = None
    expected_rewards: Optional[dict] = None
    tags: List[str] = []
    likes_count: int = 0
    rating_avg: float = 0.0
    rating_count: int = 0
    copies_count: int = 0
    created_at: Optional[datetime] = None

    @classmethod
    def model_validate(cls, obj, username="匿名用户", avatar=None):
        return cls(
            id=str(obj.id),
            user_id=str(obj.user_id),
            username=username,
            avatar=avatar,
            title=obj.title,
            description=obj.description,
            category=obj.category,
            intensity=obj.intensity,
            week_template=obj.week_template,
            expected_rewards=obj.expected_rewards,
            tags=obj.tags or [],
            likes_count=obj.likes_count or 0,
            rating_avg=float(obj.rating_avg or 0),
            rating_count=obj.rating_count or 0,
            copies_count=obj.copies_count or 0,
            created_at=obj.created_at,
        )


class SharedPlanDetail(BaseModel):
    id: str
    user_id: str
    username: str
    avatar: Optional[str] = None
    title: str
    description: Optional[str] = None
    category: Optional[str] = None
    intensity: Optional[str] = None
    week_template: Optional[dict] = None
    expected_rewards: Optional[dict] = None
    tags: List[str] = []
    likes_count: int = 0
    rating_avg: float = 0.0
    rating_count: int = 0
    copies_count: int = 0
    created_at: Optional[datetime] = None
    reviews: List[PlanReviewResponse] = []
    is_owner: bool = False

    @classmethod
    def model_validate(cls, obj, username="匿名用户", avatar=None, reviews=None, is_owner=False):
        return cls(
            id=str(obj.id),
            user_id=str(obj.user_id),
            username=username,
            avatar=avatar,
            title=obj.title,
            description=obj.description,
            category=obj.category,
            intensity=obj.intensity,
            week_template=obj.week_template,
            expected_rewards=obj.expected_rewards,
            tags=obj.tags or [],
            likes_count=obj.likes_count or 0,
            rating_avg=float(obj.rating_avg or 0),
            rating_count=obj.rating_count or 0,
            copies_count=obj.copies_count or 0,
            created_at=obj.created_at,
            reviews=reviews or [],
            is_owner=is_owner,
        )


class MarketSearchParams(BaseModel):
    keyword: Optional[str] = None
    category: Optional[str] = None
    intensity: Optional[str] = None
    tag: Optional[str] = None
    sort: str = "latest"  # latest, popular, top_rated
    page: int = 1
    page_size: int = 20
