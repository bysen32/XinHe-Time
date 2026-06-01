from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.routers.auth import get_current_user
from app.models.user import User
from app.models.token_usage import TokenUsage
from app.models.user_attributes import UserAttributes
from app.models.achievement import Achievement
from app.models.goal import Goal
from app.models.shared_plan import SharedPlan
from app.models.plan_review import PlanReview
from app.models.admin_user import AdminUser
from datetime import datetime, timedelta

router = APIRouter(prefix="/api/admin", tags=["admin"])


def verify_admin(token: str = Depends(get_current_user), db: Session = Depends(get_db)):
    # 简版：检查是否有admin账号关联
    user = db.query(AdminUser).filter(AdminUser.username == token.username).first()
    if not user:
        raise HTTPException(status_code=403, detail="需要管理员权限")
    return user


@router.get("/dashboard")
def get_dashboard(db: Session = Depends(get_db)):
    total_users = db.query(User).count()
    today = datetime.utcnow().date()
    today_start = datetime.combine(today, datetime.min.time())

    active_today = db.query(User).filter(User.last_login >= today_start).count()

    token_data = db.query(TokenUsage).filter(
        TokenUsage.date >= today_start
    ).all()
    today_tokens = sum(t.total_tokens for t in token_data)

    month_start = today_start - timedelta(days=30)
    month_tokens = db.query(TokenUsage).filter(
        TokenUsage.date >= month_start
    ).all()
    total_month_tokens = sum(t.total_tokens for t in month_tokens)
    total_cost = sum(t.estimated_cost for t in month_tokens)

    return {
        "total_users": total_users,
        "active_today": active_today,
        "today_tokens": today_tokens,
        "month_tokens": total_month_tokens,
        "month_cost": round(total_cost, 2),
    }


@router.get("/users")
def list_users(search: str = "", page: int = 1, db: Session = Depends(get_db)):
    query = db.query(User)
    if search:
        query = query.filter(User.username.ilike(f"%{search}%"))
    total = query.count()
    users = query.order_by(User.created_at.desc()).offset((page - 1) * 20).limit(20).all()

    result = []
    for u in users:
        attrs = db.query(UserAttributes).filter(UserAttributes.user_id == u.id).first()
        tokens = db.query(TokenUsage).filter(TokenUsage.user_id == u.id).all()
        result.append({
            "id": str(u.id),
            "username": u.username,
            "email": u.email,
            "total_points": attrs.total_points if attrs else 0,
            "total_tokens": sum(t.total_tokens for t in tokens),
            "is_active": u.is_active,
            "created_at": u.created_at,
            "last_login": u.last_login,
        })

    return {"total": total, "page": page, "users": result}


@router.get("/users/{user_id}")
def get_user_detail(user_id: str, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="用户不存在")

    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user_id).first()
    goals = db.query(Goal).filter(Goal.user_id == user_id).all()
    tokens = db.query(TokenUsage).filter(TokenUsage.user_id == user_id).order_by(
        TokenUsage.date.desc()
    ).limit(30).all()

    return {
        "user": {
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "phone": user.phone,
            "is_active": user.is_active,
            "created_at": user.created_at,
            "last_login": user.last_login,
        },
        "attributes": {
            "strength": attrs.strength if attrs else 0,
            "charm": attrs.charm if attrs else 0,
            "vitality": attrs.vitality if attrs else 0,
            "knowledge": attrs.knowledge if attrs else 0,
            "endurance": attrs.endurance if attrs else 0,
            "wisdom": attrs.wisdom if attrs else 0,
            "total_points": attrs.total_points if attrs else 0,
        } if attrs else None,
        "goals_count": len(goals),
        "token_usage": [{
            "date": t.date,
            "input": t.input_tokens,
            "output": t.output_tokens,
            "total": t.total_tokens,
            "purpose": t.purpose,
            "cost": t.estimated_cost,
        } for t in tokens],
    }


@router.get("/plans")
def list_plans(page: int = 1, db: Session = Depends(get_db)):
    plans = db.query(SharedPlan).order_by(SharedPlan.created_at.desc()).offset(
        (page - 1) * 20
    ).limit(20).all()
    return [{
        "id": str(p.id),
        "title": p.title,
        "user_id": str(p.user_id),
        "copies_count": p.copies_count,
        "is_active": p.is_active,
        "created_at": p.created_at,
    } for p in plans]


@router.post("/plans/{plan_id}/toggle")
def toggle_plan(plan_id: str, db: Session = Depends(get_db)):
    plan = db.query(SharedPlan).filter(SharedPlan.id == plan_id).first()
    if not plan:
        raise HTTPException(status_code=404, detail="计划不存在")
    plan.is_active = not plan.is_active
    db.commit()
    return {"message": "ok", "is_active": plan.is_active}
