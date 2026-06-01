from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func, desc, extract, cast, Date, case
from app.database import get_db
from app.models.task import Task
from app.models.task_reward import TaskReward
from app.models.user_attributes import UserAttributes
from app.models.goal import Goal
from app.models.progress import ProgressLog
from app.routers.auth import get_current_user
from app.models.user import User
from datetime import datetime, timedelta, date
from typing import Optional

router = APIRouter(prefix="/api/stats", tags=["stats"])


@router.get("/summary")
def get_summary(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取用户总体统计数据"""
    now = datetime.utcnow()
    today = now.date()

    # 总任务数 / 已完成数
    total_tasks = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id
    ).scalar() or 0

    completed_tasks = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id,
        Task.status == "done",
    ).scalar() or 0

    # 今日统计
    today_total = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id,
        Task.date == today,
    ).scalar() or 0

    today_done = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id,
        Task.date == today,
        Task.status == "done",
    ).scalar() or 0

    # 本周统计 (周一 ~ 周日)
    week_start = today - timedelta(days=today.weekday())
    week_total = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id,
        Task.date >= week_start,
        Task.date <= today,
    ).scalar() or 0

    week_done = db.query(func.count(Task.id)).filter(
        Task.user_id == user.id,
        Task.date >= week_start,
        Task.date <= today,
        Task.status == "done",
    ).scalar() or 0

    # 连续完成天数
    streak = 0
    check_date = today - timedelta(days=1)
    while True:
        count = db.query(func.count(Task.id)).filter(
            Task.user_id == user.id,
            Task.date == check_date,
            Task.status == "done",
        ).scalar() or 0
        if count > 0:
            streak += 1
            check_date -= timedelta(days=1)
        else:
            break

    # 最长连续天数
    longest_streak = streak  # 简化计算，后续可以优化
    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user.id).first()

    return {
        "total_tasks": total_tasks,
        "completed_tasks": completed_tasks,
        "completion_rate": round((completed_tasks / total_tasks * 100) if total_tasks > 0 else 0, 1),
        "today_total": today_total,
        "today_done": today_done,
        "today_rate": round((today_done / today_total * 100) if today_total > 0 else 0, 1),
        "week_total": week_total,
        "week_done": week_done,
        "week_rate": round((week_done / week_total * 100) if week_total > 0 else 0, 1),
        "current_streak": streak,
        "longest_streak": max(streak, longest_streak),
        "total_points": attrs.total_points if attrs else 0,
        "goals_count": db.query(func.count(Goal.id)).filter(Goal.user_id == user.id).scalar() or 0,
    }


@router.get("/daily")
def get_daily_stats(
    days: int = Query(30, ge=7, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取每日完成情况，用于折线图"""
    since = datetime.utcnow().date() - timedelta(days=days - 1)

    results = (
        db.query(
            Task.date,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == "done", 1), else_=0)).label("done"),
            func.coalesce(func.sum(Task.duration_min), 0).label("minutes"),
        )
        .filter(
            Task.user_id == user.id,
            Task.date >= since,
        )
        .group_by(Task.date)
        .order_by(Task.date)
        .all()
    )

    # 填充没有任务的日期
    data = []
    for i in range(days):
        d = since + timedelta(days=i)
        matched = [r for r in results if r.date == d]
        if matched:
            r = matched[0]
            data.append({
                "date": d.isoformat(),
                "total": r.total,
                "done": r.done,
                "minutes": r.minutes,
                "rate": round((r.done / r.total * 100) if r.total > 0 else 0, 1),
            })
        else:
            data.append({
                "date": d.isoformat(),
                "total": 0,
                "done": 0,
                "minutes": 0,
                "rate": 0,
            })

    return {"data": data, "total_days": days}


@router.get("/heatmap")
def get_heatmap(
    months: int = Query(6, ge=1, le=12),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取热力图数据，用于 GitHub 风格贡献图"""
    today = datetime.utcnow().date()
    since = today - timedelta(days=months * 30)

    results = (
        db.query(
            Task.date,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == "done", 1), else_=0)).label("done"),
        )
        .filter(
            Task.user_id == user.id,
            Task.date >= since,
            Task.date <= today,
        )
        .group_by(Task.date)
        .order_by(Task.date)
        .all()
    )

    max_done = max((r.done for r in results), default=0)

    heatmap_data = {}
    for r in results:
        heatmap_data[r.date.isoformat()] = {
            "total": r.total,
            "done": r.done,
            "intensity": round(r.done / max_done * 4, 0) if max_done > 0 else 0,
        }

    return {
        "data": heatmap_data,
        "since": since.isoformat(),
        "until": today.isoformat(),
        "max_done": max_done,
    }


@router.get("/attributes")
def get_attribute_trend(
    days: int = Query(30, ge=7, le=365),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取属性变化趋势"""
    since = datetime.utcnow().date() - timedelta(days=days - 1)

    # 按日期汇总每个任务的奖励
    results = (
        db.query(
            Task.date,
            func.sum(TaskReward.strength).label("strength"),
            func.sum(TaskReward.charm).label("charm"),
            func.sum(TaskReward.vitality).label("vitality"),
            func.sum(TaskReward.knowledge).label("knowledge"),
            func.sum(TaskReward.endurance).label("endurance"),
            func.sum(TaskReward.wisdom).label("wisdom"),
            func.sum(TaskReward.total_points).label("points"),
        )
        .join(TaskReward, TaskReward.task_id == Task.id)
        .filter(
            Task.user_id == user.id,
            Task.date >= since,
            Task.status == "done",
        )
        .group_by(Task.date)
        .order_by(Task.date)
        .all()
    )

    # 获取当前总属性
    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user.id).first()

    # 计算累计属性
    daily = []
    running = {
        "strength": 0, "charm": 0, "vitality": 0,
        "knowledge": 0, "endurance": 0, "wisdom": 0, "points": 0,
    }

    for r in results:
        for key in ["strength", "charm", "vitality", "knowledge", "endurance", "wisdom", "points"]:
            val = getattr(r, key, 0) or 0
            running[key] += val
        daily.append({
            "date": r.date.isoformat(),
            **{k: running[k] for k in running},
        })

    current = {
        "strength": attrs.strength if attrs else 0,
        "charm": attrs.charm if attrs else 0,
        "vitality": attrs.vitality if attrs else 0,
        "knowledge": attrs.knowledge if attrs else 0,
        "endurance": attrs.endurance if attrs else 0,
        "wisdom": attrs.wisdom if attrs else 0,
        "total_points": attrs.total_points if attrs else 0,
    }

    return {
        "daily": daily,
        "current": current,
    }


@router.get("/categories")
def get_category_stats(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """按分类统计任务完成情况"""
    results = (
        db.query(
            Goal.category,
            func.count(Task.id).label("total"),
            func.sum(case((Task.status == "done", 1), else_=0)).label("done"),
            func.coalesce(func.sum(Task.duration_min), 0).label("minutes"),
        )
        .join(Goal, Goal.id == Task.goal_id)
        .filter(Task.user_id == user.id)
        .group_by(Goal.category)
        .all()
    )

    CATEGORY_LABELS = {
        "fitness": "健身", "study": "学习", "work": "工作",
        "creation": "创作", "reading": "阅读",
    }

    categories = []
    for r in results:
        categories.append({
            "category": r.category or "other",
            "label": CATEGORY_LABELS.get(r.category, r.category or "其他"),
            "total": r.total,
            "done": r.done,
            "minutes": r.minutes,
            "rate": round((r.done / r.total * 100) if r.total > 0 else 0, 1),
        })

    return {"categories": categories}


@router.get("/weekly-overview")
def get_weekly_overview(
    week_offset: int = Query(0, ge=-52, le=52),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取某周的概览数据"""
    today = datetime.utcnow().date()
    monday = today - timedelta(days=today.weekday()) + timedelta(weeks=week_offset)

    week_days = []
    for i in range(7):
        d = monday + timedelta(days=i)
        count = db.query(func.count(Task.id)).filter(
            Task.user_id == user.id,
            Task.date == d,
        ).scalar() or 0

        done = db.query(func.count(Task.id)).filter(
            Task.user_id == user.id,
            Task.date == d,
            Task.status == "done",
        ).scalar() or 0

        minutes = db.query(func.coalesce(func.sum(Task.duration_min), 0)).filter(
            Task.user_id == user.id,
            Task.date == d,
            Task.status == "done",
        ).scalar() or 0

        week_days.append({
            "date": d.isoformat(),
            "weekday": d.weekday(),
            "total": count,
            "done": done,
            "minutes": minutes,
        })

    return {
        "week_start": monday.isoformat(),
        "week_end": (monday + timedelta(days=6)).isoformat(),
        "days": week_days,
    }
