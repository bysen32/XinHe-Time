"""个人中心路由 - 属性、转职、档案"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.user import User
from app.models.user_attributes import UserAttributes
from app.models.goal import Goal
from app.models.task import Task
from app.models.career import Career, CAREER_LINES, LEVEL_NAMES
from app.routers.auth import get_current_user
from app.services.rewards import get_career_progress

router = APIRouter(prefix="/api/profile", tags=["profile"])


@router.get("/")
def get_profile(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """获取用户完整档案（属性+所有职业进度）"""
    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user.id).first()
    if not attrs:
        attrs = UserAttributes(user_id=user.id)
        db.add(attrs)
        db.commit()

    careers = db.query(Career).filter(Career.user_id == user.id).all()
    career_codes = {c.career_code for c in careers}
    for code in CAREER_LINES:
        if code not in career_codes:
            c = Career(user_id=user.id, career_code=code)
            db.add(c)
            careers.append(c)
    db.commit()

    current_career = next((c for c in careers if c.is_current), careers[0] if careers else None)

    return {
        "attributes": {
            "strength": attrs.strength or 0,
            "charm": attrs.charm or 0,
            "vitality": attrs.vitality or 0,
            "knowledge": attrs.knowledge or 0,
            "endurance": attrs.endurance or 0,
            "wisdom": attrs.wisdom or 0,
            "total_points": attrs.total_points or 0,
        },
        "current_career": get_career_progress(attrs, current_career) if current_career else None,
        "careers": [get_career_progress(attrs, c) for c in careers],
        "goals_count": db.query(Goal).filter(Goal.user_id == user.id).count(),
        "tasks_done": db.query(Task).filter(Task.user_id == user.id, Task.status == "done").count(),
    }


@router.post("/career/switch")
def switch_career(career_code: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """切换当前激活的职业"""
    if career_code not in CAREER_LINES:
        raise HTTPException(status_code=400, detail=f"无效的职业代码: {career_code}")

    db.query(Career).filter(Career.user_id == user.id).update({"is_current": False})
    career = db.query(Career).filter(
        Career.user_id == user.id,
        Career.career_code == career_code,
    ).first()
    if not career:
        career = Career(user_id=user.id, career_code=career_code)
        db.add(career)
    career.is_current = True
    db.commit()

    return {"message": f"已切换到 {CAREER_LINES[career_code]['name']}", "career_code": career_code}


@router.get("/career/milestones")
def get_milestones(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """获取晋升历史"""
    from app.models.career import CareerMilestone
    milestones = db.query(CareerMilestone).filter(
        CareerMilestone.user_id == user.id
    ).order_by(CareerMilestone.created_at.desc()).limit(20).all()

    return [{
        "career_code": m.career_code,
        "career_name": CAREER_LINES.get(m.career_code, {}).get("name", m.career_code),
        "type": m.milestone_type,
        "from_level": m.from_level,
        "to_level": m.to_level,
        "from_stars": m.from_stars,
        "to_stars": m.to_stars,
        "level_name": LEVEL_NAMES[m.to_level] if m.milestone_type == "level_up" and m.to_level < len(LEVEL_NAMES) else None,
        "created_at": m.created_at,
    } for m in milestones]
