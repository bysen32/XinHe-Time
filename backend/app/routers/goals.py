from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.goal import Goal
from app.models.task import Task
from app.models.task_reward import TaskReward
from app.schemas.goal import GoalCreate, GoalResponse, TaskTreeNode
from app.routers.auth import get_current_user
from app.models.user import User
from datetime import datetime, date
from collections import defaultdict

router = APIRouter(prefix="/api/goals", tags=["goals"])


@router.post("", response_model=GoalResponse)
def create_goal(data: GoalCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = Goal(
        user_id=user.id,
        title=data.title,
        description=data.description,
        category=data.category,
        intensity=data.intensity,
        color=data.color,
        start_date=datetime.combine(data.start_date, datetime.min.time()),
        end_date=datetime.combine(data.end_date, datetime.min.time()),
        working_days=data.working_days,
        custom_rewards=data.custom_rewards,
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)
    return GoalResponse.model_validate(goal)


@router.get("", response_model=list[GoalResponse])
def list_goals(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goals = db.query(Goal).filter(Goal.user_id == user.id).order_by(Goal.created_at.desc()).all()
    return [GoalResponse.model_validate(g) for g in goals]


@router.get("/{goal_id}", response_model=GoalResponse)
def get_goal(goal_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")
    return GoalResponse.model_validate(goal)


@router.patch("/{goal_id}", response_model=GoalResponse)
def update_goal(goal_id: str, data: GoalCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")
    for key, value in data.model_dump().items():
        if key == "start_date" or key == "end_date":
            value = datetime.combine(value, datetime.min.time())
        setattr(goal, key, value)
    db.commit()
    db.refresh(goal)
    return GoalResponse.model_validate(goal)


@router.get("/{goal_id}/tasks/tree", response_model=TaskTreeNode)
def get_goal_task_tree(goal_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """获取目标的任务树（按日期分组，叶子节点为可勾选任务）"""
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")

    tasks = db.query(Task).filter(
        Task.goal_id == goal_id,
        Task.user_id == user.id,
    ).order_by(Task.date, Task.sort_order, Task.start_time).all()

    # 按日期分组
    date_groups = defaultdict(list)
    for t in tasks:
        d = t.date.isoformat() if isinstance(t.date, date) else str(t.date)
        date_groups[d].append(t)

    # 统计
    total = len(tasks)
    done = sum(1 for t in tasks if t.status == "done")
    date_keys = sorted(date_groups.keys())

    root = TaskTreeNode(
        key=f"goal_{goal_id}",
        title=goal.title,
        type="goal",
        color=goal.color,
        category=goal.category,
        progress=goal.progress,
        count=total,
        done_count=done,
    )

    for d in date_keys:
        group_tasks = date_groups[d]
        group_done = sum(1 for t in group_tasks if t.status == "done")
        day_label = d
        # 显示中文星期
        try:
            dt = date.fromisoformat(d)
            weekdays = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]
            day_label = f"{d} {weekdays[dt.weekday()]}"
        except:
            pass

        group_node = TaskTreeNode(
            key=f"date_{goal_id}_{d}",
            title=day_label,
            type="group",
            count=len(group_tasks),
            done_count=group_done,
        )

        for t in group_tasks:
            start_str = t.start_time.strftime("%H:%M") if t.start_time else ""
            end_str = t.end_time.strftime("%H:%M") if t.end_time else ""
            time_str = f" {start_str}-{end_str}" if start_str and end_str else (f" {start_str}" if start_str else "")

            task_node = TaskTreeNode(
                key=f"task_{t.id}",
                title=t.title,
                type="task",
                task_id=str(t.id),
                status=t.status,
                date=d,
                start_time=start_str,
                end_time=end_str,
                duration_min=t.duration_min,
                children=[],
            )
            group_node.children.append(task_node)

        root.children.append(group_node)

    return root


@router.delete("/{goal_id}")
def delete_goal(goal_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")
    db.delete(goal)
    db.commit()
    return {"message": "已删除"}
