from fastapi import APIRouter, Depends, HTTPException
import logging
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.task import Task
from app.models.goal import Goal
from app.models.task_reward import TaskReward
from app.schemas.goal import TaskCreate, TaskUpdate, TaskResponse
from app.routers.auth import get_current_user
from app.models.user import User
from app.services.rewards import apply_task_reward
from app.services.habit import learn_from_task

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


@router.post("", response_model=TaskResponse)
def create_task(data: TaskCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == data.goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")
    
    # 自动分配起止时间
    start_time = data.start_time
    end_time = data.end_time
    
    if not start_time:
        # 查找当天该用户最后一个任务的结束时间，从那里开始
        from datetime import time as time_type
        last_task = db.query(Task).filter(
            Task.user_id == user.id,
            Task.date == data.date,
        ).order_by(Task.end_time.desc().nullslast()).first()
        
        if last_task and last_task.end_time:
            # 接在上一个任务后面（+10分钟间隔）
            h, m = last_task.end_time.hour, last_task.end_time.minute
            total_min = h * 60 + m + 10
            start_time = time_type(hour=(total_min // 60) % 24, minute=total_min % 60)
        else:
            start_time = time_type(hour=9, minute=0)
    
    if not end_time and start_time:
        from datetime import time as time_type
        total_min = start_time.hour * 60 + start_time.minute + data.duration_min
        end_time = time_type(hour=(total_min // 60) % 24, minute=total_min % 60)
    
    task = Task(
        goal_id=data.goal_id,
        user_id=user.id,
        title=data.title,
        description=data.description,
        date=data.date,
        start_time=start_time,
        end_time=end_time,
        duration_min=data.duration_min,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return TaskResponse.model_validate(task)


@router.get("", response_model=list[TaskResponse])
def list_tasks(
    date: str = None,
    date_from: str = None,
    date_to: str = None,
    goal_id: str = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Task).filter(Task.user_id == user.id)
    if date:
        from datetime import date as date_type
        query = query.filter(Task.date == date_type.fromisoformat(date))
    if date_from:
        from datetime import date as date_type
        query = query.filter(Task.date >= date_type.fromisoformat(date_from))
    if date_to:
        from datetime import date as date_type
        query = query.filter(Task.date <= date_type.fromisoformat(date_to))
    if goal_id:
        query = query.filter(Task.goal_id == goal_id)
    tasks = query.order_by(Task.date, Task.sort_order, Task.start_time).all()

    # 批量查询 TaskReward（已完成任务的奖励）
    task_ids = [t.id for t in tasks]
    rewards = {}
    if task_ids:
        reward_rows = db.query(TaskReward).filter(
            TaskReward.task_id.in_(task_ids)
        ).all()
        for r in reward_rows:
            rewards[str(r.task_id)] = r

    return [TaskResponse.model_validate(t, reward_db=rewards.get(str(t.id))) for t in tasks]


@router.patch("/{task_id}", response_model=TaskResponse)
def update_task(
    task_id: str,
    data: TaskUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    for key, value in data.model_dump(exclude_none=True).items():
        setattr(task, key, value)
    db.commit()
    db.refresh(task)
    return TaskResponse.model_validate(task)


@router.post("/{task_id}/done")
def complete_task(task_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")

    # 如果已经完成，不重复奖励
    already_done = task.status == "done"

    task.status = "done"

    reward_result = None
    if not already_done:
        # 获取目标信息
        goal = db.query(Goal).filter(Goal.id == task.goal_id).first()
        if goal:
            # 应用奖励
            reward_result = apply_task_reward(
                db=db,
                task_id=task.id,
                user_id=user.id,
                goal_id=goal.id,
                duration_min=task.duration_min or 30,
                goal_category=goal.category or "study",
                goal_intensity=goal.intensity or "medium",
            )

        # 学习用户习惯
        try:
            learn_from_task(db, task, goal)
        except Exception as e:
            logger.error(f"习惯学习失败: {e}")

    db.commit()

    return {
        "message": "已完成",
        "task_id": task_id,
        "reward": reward_result,
    }


@router.delete("/{task_id}")
def delete_task(task_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    task = db.query(Task).filter(Task.id == task_id, Task.user_id == user.id).first()
    if not task:
        raise HTTPException(status_code=404, detail="任务不存在")
    
    # 删除关联的奖励记录
    db.query(TaskReward).filter(TaskReward.task_id == task_id).delete()
    db.delete(task)
    db.commit()
    
    return {"message": "已删除", "task_id": task_id}


@router.post("/clear-all")
def clear_all_data(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """一键清空当前用户的所有目标、任务、奖励和属性数据"""
    # 按依赖顺序删除
    db.query(TaskReward).filter(
        TaskReward.user_id == user.id
    ).delete()

    db.query(Task).filter(
        Task.user_id == user.id
    ).delete()

    from app.models.goal_completion_reward import GoalCompletionReward
    from app.models.progress import ProgressLog
    
    db.query(GoalCompletionReward).filter(
        GoalCompletionReward.user_id == user.id
    ).delete()
    
    db.query(ProgressLog).filter(
        ProgressLog.user_id == user.id
    ).delete()

    db.query(Goal).filter(
        Goal.user_id == user.id
    ).delete()

    from app.models.user_attributes import UserAttributes
    from app.models.career import Career, CareerMilestone
    
    db.query(CareerMilestone).filter(
        CareerMilestone.user_id == user.id
    ).delete()

    db.query(Career).filter(
        Career.user_id == user.id
    ).delete()

    db.query(UserAttributes).filter(
        UserAttributes.user_id == user.id
    ).delete()

    db.commit()
    return {"message": "已清空所有目标、任务和进度数据"}
