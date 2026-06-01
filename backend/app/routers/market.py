from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import desc, func, or_
from app.database import get_db
from app.models.shared_plan import SharedPlan
from app.models.plan_review import PlanReview
from app.models.copy_record import CopyRecord
from app.models.goal import Goal
from app.models.task import Task
from app.models.user import User
from app.routers.auth import get_current_user
from app.schemas.market import (
    SharePlanRequest,
    PlanReviewRequest,
    PlanReviewResponse,
    SharedPlanResponse,
    SharedPlanDetail,
    MarketSearchParams,
)
from datetime import datetime, timedelta
import json

router = APIRouter(prefix="/api/market", tags=["market"])


def _build_plan_response(plan: SharedPlan, db: Session) -> dict:
    """构建带有用户名和头像的响应"""
    user = db.query(User).filter(User.id == plan.user_id).first()
    username = user.username if user else "匿名用户"
    avatar = user.avatar if user else None
    return SharedPlanResponse.model_validate(plan, username=username, avatar=avatar)


# ==================== 列表 & 搜索 ====================


@router.get("/plans", response_model=dict)
def list_plans(
    keyword: str = Query(None),
    category: str = Query(None),
    intensity: str = Query(None),
    tag: str = Query(None),
    sort: str = Query("latest"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """搜索和筛选模板市场"""
    query = db.query(SharedPlan).filter(SharedPlan.is_active == True)

    # 关键词搜索（标题 + 描述）
    if keyword:
        kw = f"%{keyword}%"
        query = query.filter(
            or_(SharedPlan.title.ilike(kw), SharedPlan.description.ilike(kw))
        )

    # 分类筛选
    if category:
        query = query.filter(SharedPlan.category == category)

    # 难度筛选
    if intensity:
        query = query.filter(SharedPlan.intensity == intensity)

    # 标签筛选
    if tag:
        query = query.filter(SharedPlan.tags.contains(tag))

    # 排序
    if sort == "popular":
        query = query.order_by(desc(SharedPlan.copies_count))
    elif sort == "top_rated":
        query = query.order_by(desc(SharedPlan.rating_avg))
    else:  # latest
        query = query.order_by(desc(SharedPlan.created_at))

    # 分页
    total = query.count()
    plans = query.offset((page - 1) * page_size).limit(page_size).all()

    return {
        "items": [
            _build_plan_response(p, db).model_dump() for p in plans
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


# ==================== 详情 ====================


@router.get("/plans/{plan_id}", response_model=SharedPlanDetail)
def get_plan_detail(
    plan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取模板详情，包含评价列表"""
    plan = db.query(SharedPlan).filter(SharedPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="模板不存在")

    # 发布者信息
    owner = db.query(User).filter(User.id == plan.user_id).first()
    username = owner.username if owner else "匿名用户"
    avatar = owner.avatar if owner else None

    # 评价列表
    reviews_raw = (
        db.query(PlanReview).filter(PlanReview.shared_plan_id == plan_id)
        .order_by(desc(PlanReview.created_at))
        .all()
    )
    reviews = []
    for r in reviews_raw:
        review_user = db.query(User).filter(User.id == r.user_id).first()
        reviews.append(
            PlanReviewResponse.model_validate(
                r,
                username=review_user.username if review_user else "匿名用户",
                avatar=review_user.avatar if review_user else None,
            )
        )

    return SharedPlanDetail.model_validate(
        plan,
        username=username,
        avatar=avatar,
        reviews=[r.model_dump() for r in reviews],
        is_owner=str(plan.user_id) == str(user.id),
    )


# ==================== 共享计划 ====================


@router.post("/plans")
def share_plan(
    data: SharePlanRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """将用户的目标共享为模板"""
    # 验证目标存在且属于当前用户
    goal = (
        db.query(Goal)
        .filter(Goal.id == data.goal_id, Goal.user_id == user.id)
        .first()
    )
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")

    # 检查是否已共享过
    existing = (
        db.query(SharedPlan)
        .filter(
            SharedPlan.goal_id == data.goal_id,
            SharedPlan.user_id == user.id,
            SharedPlan.is_active == True,
        )
        .first()
    )
    if existing:
        raise HTTPException(status_code=400, detail="该目标已共享，请先取消共享再重新共享")

    # 获取该目标下的任务作为周模板
    tasks = (
        db.query(Task)
        .filter(Task.goal_id == goal.id)
        .order_by(Task.sort_order)
        .all()
    )

    week_template = {
        "goal_title": goal.title,
        "goal_description": goal.description,
        "goal_category": goal.category,
        "goal_intensity": goal.intensity,
        "working_days": goal.working_days,
        "tasks": [
            {
                "title": t.title,
                "description": t.description,
                "duration_min": t.duration_min,
                "sort_order": t.sort_order,
            }
            for t in tasks
        ],
        "custom_rewards": goal.custom_rewards,
    }

    plan = SharedPlan(
        user_id=user.id,
        goal_id=goal.id,
        title=data.title or goal.title,
        description=data.description or goal.description,
        category=data.category or goal.category,
        intensity=data.intensity or goal.intensity,
        week_template=week_template,
        expected_rewards={},  # AI 可为每个模板生成预期收益
        tags=data.tags,
    )
    db.add(plan)
    db.commit()
    db.refresh(plan)

    # 标记目标已共享
    goal.is_shared = True
    db.commit()

    return _build_plan_response(plan, db)


# ==================== 取消共享 ====================


@router.delete("/plans/{plan_id}")
def unshare_plan(
    plan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """取消共享模板"""
    plan = (
        db.query(SharedPlan)
        .filter(SharedPlan.id == plan_id, SharedPlan.user_id == user.id)
        .first()
    )
    if not plan:
        raise HTTPException(status_code=404, detail="模板不存在或无权操作")

    plan.is_active = False
    db.commit()

    # 更新目标共享状态
    goal = db.query(Goal).filter(Goal.id == plan.goal_id).first()
    if goal:
        goal.is_shared = False
        db.commit()

    return {"message": "已取消共享"}


# ==================== 复制计划 ====================


@router.post("/plans/{plan_id}/copy")
def copy_plan(
    plan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """复制一个模板到自己的目标列表"""
    plan = db.query(SharedPlan).filter(SharedPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="模板不存在")

    template = plan.week_template
    if not template:
        raise HTTPException(status_code=400, detail="模板内容为空")

    # 创建新目标
    goal = Goal(
        user_id=user.id,
        title=plan.title,
        description=plan.description,
        category=plan.category,
        intensity=plan.intensity,
        color="#4CAF50",  # 默认颜色
        start_date=datetime.utcnow(),
        end_date=datetime.utcnow() + timedelta(days=30),  # 默认一个月
        working_days=template.get("working_days", [1, 2, 3, 4, 5]),
        custom_rewards=template.get("custom_rewards", []),
        is_shared=False,
        status="planning",
    )
    db.add(goal)
    db.flush()

    # 创建任务
    for i, task_data in enumerate(template.get("tasks", [])):
        task = Task(
            goal_id=goal.id,
            user_id=user.id,
            title=task_data.get("title", f"任务{i+1}"),
            description=task_data.get("description"),
            date=datetime.utcnow().date(),
            duration_min=task_data.get("duration_min", 30),
            status="pending",
            sort_order=task_data.get("sort_order", i),
        )
        db.add(task)

    # 记录复制
    record = CopyRecord(
        shared_plan_id=plan_id,
        user_id=user.id,
        target_goal_id=goal.id,
        adjustments={},
    )
    db.add(record)

    # 更新复制计数
    plan.copies_count = (plan.copies_count or 0) + 1
    db.commit()
    db.refresh(goal)

    return {
        "message": "复制成功",
        "goal_id": str(goal.id),
        "title": plan.title,
    }


# ==================== 评价 ====================


@router.post("/plans/{plan_id}/review")
def review_plan(
    plan_id: str,
    data: PlanReviewRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """提交评价（评分1-5 + 评论）"""
    if data.rating < 1 or data.rating > 5:
        raise HTTPException(status_code=400, detail="评分范围为1-5")

    plan = db.query(SharedPlan).filter(SharedPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="模板不存在")

    # 检查是否已经评价过
    existing = (
        db.query(PlanReview)
        .filter(
            PlanReview.shared_plan_id == plan_id,
            PlanReview.user_id == user.id,
        )
        .first()
    )
    if existing:
        # 更新已有评价
        existing.rating = data.rating
        if data.comment is not None:
            existing.comment = data.comment
    else:
        review = PlanReview(
            shared_plan_id=plan_id,
            user_id=user.id,
            rating=data.rating,
            comment=data.comment,
        )
        db.add(review)

    db.commit()

    # 重新计算平均分
    stats = (
        db.query(
            func.avg(PlanReview.rating).label("avg"),
            func.count(PlanReview.id).label("cnt"),
        )
        .filter(PlanReview.shared_plan_id == plan_id)
        .first()
    )
    plan.rating_avg = round(float(stats.avg), 1) if stats.avg else 0
    plan.rating_count = stats.cnt or 0
    db.commit()

    return {
        "message": "评价成功",
        "rating_avg": plan.rating_avg,
        "rating_count": plan.rating_count,
    }


# ==================== 点赞 ====================


@router.post("/plans/{plan_id}/like")
def like_plan(
    plan_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """点赞（切换式，无独立点赞表时简单递加）"""
    plan = db.query(SharedPlan).filter(SharedPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="模板不存在")

    plan.likes_count = (plan.likes_count or 0) + 1
    db.commit()

    return {"likes_count": plan.likes_count}


# ==================== 我共享的模板 ====================


@router.get("/my-plans")
def my_plans(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """查看自己共享的模板"""
    plans = (
        db.query(SharedPlan)
        .filter(SharedPlan.user_id == user.id, SharedPlan.is_active == True)
        .order_by(desc(SharedPlan.created_at))
        .all()
    )
    return [_build_plan_response(p, db).model_dump() for p in plans]


# ==================== 获取分类/难度筛选选项 ====================


@router.get("/filters")
def get_filters():
    """返回可用的筛选选项"""
    return {
        "categories": [
            {"value": "fitness", "label": "健身"},
            {"value": "study", "label": "学习"},
            {"value": "work", "label": "工作"},
            {"value": "creation", "label": "创作"},
            {"value": "reading", "label": "阅读"},
        ],
        "intensities": [
            {"value": "easy", "label": "轻松"},
            {"value": "medium", "label": "适中"},
            {"value": "hard", "label": "硬核"},
        ],
        "sorts": [
            {"value": "latest", "label": "最新"},
            {"value": "popular", "label": "最热门"},
            {"value": "top_rated", "label": "评分最高"},
        ],
    }
