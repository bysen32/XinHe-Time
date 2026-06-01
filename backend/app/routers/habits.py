"""习惯路由 - 查看和管理用户习得的时间规律"""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.habit import UserHabit
from app.routers.auth import get_current_user
from app.models.user import User
from app.services.habit import get_user_habits

router = APIRouter(prefix="/api/habits", tags=["habits"])


@router.get("")
def list_habits(
    min_confidence: float = 0.0,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """获取用户的所有习惯"""
    return get_user_habits(db, user.id, min_confidence=min_confidence)


@router.delete("/{habit_id}")
def delete_habit(
    habit_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """删除一个习惯"""
    habit = db.query(UserHabit).filter(
        UserHabit.id == habit_id,
        UserHabit.user_id == user.id,
    ).first()
    if not habit:
        raise HTTPException(status_code=404, detail="习惯不存在")
    db.delete(habit)
    db.commit()
    return {"message": "已删除习惯", "keyword": habit.keyword}


@router.delete("")
def clear_all_habits(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """清空所有习惯"""
    count = db.query(UserHabit).filter(
        UserHabit.user_id == user.id
    ).delete()
    db.commit()
    return {"message": f"已清空 {count} 个习惯"}
