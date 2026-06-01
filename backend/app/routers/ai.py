"""AI 路由 - 任务生成与智能规划"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models.goal import Goal
from app.models.task import Task
from app.routers.auth import get_current_user
from app.models.user import User
from app.schemas.goal import TaskResponse, ChatMessage, PreviewTask, ConfirmTasksRequest
from app.services.ai import generate_tasks_sync, generate_batch_tasks_sync, ai_chat_sync, ai_create_goal_sync
from app.services.habit import get_habit_context_for_goal
from datetime import date, datetime, time, timedelta
import uuid

router = APIRouter(prefix="/api/ai", tags=["ai"])


@router.post("/generate-tasks")
def ai_generate_tasks(
    data: ChatMessage,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """AI 生成任务：支持单日生成或日期范围批量生成"""
    goal_id = data.goal_id
    message = data.message  # "今天"、"本周" 或用户输入

    if not goal_id:
        raise HTTPException(status_code=400, detail="需要提供 goal_id")

    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")

    habit_context = get_habit_context_for_goal(db, user.id, goal.title, goal.category)

    # ====== 批量模式：有 date_from / date_to ======
    if data.date_from and data.date_to:
        return _generate_batch(
            db, goal, user, habit_context,
            date_from=data.date_from,
            date_to=data.date_to,
            daily_minutes=data.daily_minutes or 60,
        )

    # ====== 单日模式（原有逻辑） ======
    target_date = _parse_date(message)
    tasks_data = generate_tasks_sync(
        title=goal.title,
        description=goal.description,
        category=goal.category,
        intensity=goal.intensity,
        start_date=goal.start_date.strftime("%Y-%m-%d") if goal.start_date else "",
        end_date=goal.end_date.strftime("%Y-%m-%d") if goal.end_date else "",
        working_days=goal.working_days or [1, 2, 3, 4, 5],
        target_date=target_date.strftime("%Y-%m-%d"),
        task_count=3,
        habit_context=habit_context,
    )

    created_tasks = _create_tasks_from_data(db, goal, user, tasks_data, target_date)
    db.commit()
    for t in created_tasks:
        db.refresh(t)

    return {
        "tasks": [TaskResponse.model_validate(t) for t in created_tasks],
        "date": target_date.strftime("%Y-%m-%d"),
        "goal_title": goal.title,
    }


def _generate_batch(
    db: Session, goal, user, habit_context: str,
    date_from: str, date_to: str, daily_minutes: int,
):
    """批量生成日期范围内的任务"""
    working_days = goal.working_days or [1, 2, 3, 4, 5]

    tasks_data = generate_batch_tasks_sync(
        title=goal.title,
        description=goal.description,
        category=goal.category,
        intensity=goal.intensity,
        date_from=date_from,
        date_to=date_to,
        working_days=working_days,
        daily_minutes=daily_minutes,
        habit_context=habit_context,
    )

    if not tasks_data:
        raise HTTPException(status_code=400, detail="AI 未能生成任务计划")

    # 批量创建任务
    created_tasks = []
    for t in tasks_data:
        task_date_str = t.get("date", date_from)
        try:
            task_date = datetime.strptime(task_date_str, "%Y-%m-%d").date()
        except (ValueError, TypeError):
            task_date = datetime.strptime(date_from, "%Y-%m-%d").date()

        task = _single_task_from_dict(db, goal, user, t, task_date)
        db.add(task)
        created_tasks.append(task)

    db.commit()
    for t in created_tasks:
        db.refresh(t)

    # 统计每天的日期
    days_covered = set()
    for t in created_tasks:
        days_covered.add(str(t.date))

    return {
        "tasks": [TaskResponse.model_validate(t) for t in created_tasks],
        "date_from": date_from,
        "date_to": date_to,
        "goal_title": goal.title,
        "total_tasks": len(created_tasks),
        "days_covered": len(days_covered),
    }


@router.post("/preview-tasks")
def ai_preview_tasks(
    data: ChatMessage,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """AI 预览任务：生成但不保存，返回预览，用户可调整后再确认"""
    goal_id = data.goal_id
    message = data.message  # 用户的描述，如"今天我想重点练力量"

    if not goal_id:
        raise HTTPException(status_code=400, detail="需要提供 goal_id")

    goal = db.query(Goal).filter(Goal.id == goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")

    habit_context = get_habit_context_for_goal(db, user.id, goal.title, goal.category)

    # 解析日期：如果用户消息中包含日期，尝试提取
    target_date = _parse_date(message)

    # 用 AI 生成任务（不保存）
    tasks_data = generate_tasks_sync(
        title=goal.title,
        description=goal.description,
        category=goal.category,
        intensity=goal.intensity,
        start_date=goal.start_date.strftime("%Y-%m-%d") if goal.start_date else "",
        end_date=goal.end_date.strftime("%Y-%m-%d") if goal.end_date else "",
        working_days=goal.working_days or [1, 2, 3, 4, 5],
        target_date=target_date.strftime("%Y-%m-%d"),
        task_count=3,
        habit_context=habit_context,
        user_message=message,  # 将用户描述传入 AI 作为额外提示
    )

    # 返回预览（不写入 DB）
    preview = []
    for i, t in enumerate(tasks_data):
        preview.append(PreviewTask(
            title=t.get("title", f"任务{i+1}"),
            description=t.get("description", ""),
            duration_min=t.get("duration_min", 30),
            start_time=t.get("start_time", ""),
        ))

    return {
        "tasks": preview,
        "date": target_date.strftime("%Y-%m-%d"),
        "goal_title": goal.title,
        "goal_category": goal.category,
        "goal_color": goal.color,
    }


@router.post("/confirm-tasks")
def ai_confirm_tasks(
    data: ConfirmTasksRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """确认并保存已预览的任务"""
    goal = db.query(Goal).filter(Goal.id == data.goal_id, Goal.user_id == user.id).first()
    if not goal:
        raise HTTPException(status_code=404, detail="目标不存在")

    if not data.tasks:
        raise HTTPException(status_code=400, detail="没有任务需要创建")

    # 解析日期
    target_date = None
    if data.date:
        try:
            target_date = date.fromisoformat(data.date)
        except:
            target_date = date.today()
    else:
        target_date = date.today()

    created_tasks = []
    for pt in data.tasks:
        start_obj = None
        end_obj = None
        if pt.start_time and ":" in pt.start_time:
            parts = pt.start_time.split(":")
            h, m = int(parts[0]), int(parts[1])
            start_obj = time(hour=h, minute=m)
            total_min = h * 60 + m + pt.duration_min
            end_obj = time(hour=(total_min // 60) % 24, minute=total_min % 60)

        task = Task(
            id=uuid.uuid4(),
            goal_id=goal.id,
            user_id=user.id,
            title=pt.title,
            description=pt.description or "",
            date=target_date,
            start_time=start_obj,
            end_time=end_obj,
            duration_min=pt.duration_min,
            status="pending",
        )
        db.add(task)
        created_tasks.append(task)

    db.commit()
    for t in created_tasks:
        db.refresh(t)

    return {
        "tasks": [TaskResponse.model_validate(t) for t in created_tasks],
        "date": target_date.strftime("%Y-%m-%d"),
        "goal_title": goal.title,
        "message": f"已为「{goal.title}」创建 {len(created_tasks)} 个任务",
    }


def _single_task_from_dict(db, goal, user, t: dict, task_date: date) -> Task:
    """从 dict 创建单个 Task 对象"""
    start_time = None
    end_time = None
    start_str = t.get("start_time")
    dur = t.get("duration_min", 30)
    if start_str and ":" in start_str:
        parts = start_str.split(":")
        h, m = int(parts[0]), int(parts[1])
        start_time = time(hour=h, minute=m)
        total_min = h * 60 + m + dur
        end_h = (total_min // 60) % 24
        end_m = total_min % 60
        end_time = time(hour=end_h, minute=end_m)

    return Task(
        id=uuid.uuid4(),
        goal_id=goal.id,
        user_id=user.id,
        title=t.get("title", f"{goal.title} 任务"),
        description=t.get("description", ""),
        date=task_date,
        start_time=start_time,
        end_time=end_time,
        duration_min=dur,
        status="pending",
    )


def _create_tasks_from_data(db, goal, user, tasks_data: list, target_date: date) -> list:
    """从 AI 返回的 task_data 列表批量创建 Task"""
    created = []
    for t in tasks_data:
        task = _single_task_from_dict(db, goal, user, t, target_date)
        db.add(task)
        created.append(task)
    return created


@router.post("/create-goal")
def ai_create_goal(
    data: ChatMessage,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """AI 智能创建目标：用户输入一句话，AI 自动填充所有字段"""
    goal_data = ai_create_goal_sync(user_message=data.message)

    if not goal_data or "title" not in goal_data:
        raise HTTPException(status_code=400, detail="AI 无法解析你的目标，请描述得更具体一些")

    from datetime import date as date_type, timedelta
    today = date_type.today()
    start_date = today
    end_date = today + timedelta(days=goal_data.get("duration_days", 30))

    goal = Goal(
        id=uuid.uuid4(),
        user_id=user.id,
        title=goal_data.get("title", data.message[:50]),
        description=goal_data.get("description", ""),
        category=goal_data.get("category", "study"),
        intensity=goal_data.get("intensity", "medium"),
        color=goal_data.get("color", "#2196F3"),
        start_date=start_date,
        end_date=end_date,
        working_days=goal_data.get("working_days", [1, 2, 3, 4, 5, 6]),
        status="active",
    )
    db.add(goal)
    db.commit()
    db.refresh(goal)

    created_tasks = []
    if goal_data.get("auto_generate_tasks", True):
        tasks_data = generate_tasks_sync(
            title=goal.title,
            description=goal.description,
            category=goal.category,
            intensity=goal.intensity,
            start_date=goal.start_date.strftime("%Y-%m-%d"),
            end_date=goal.end_date.strftime("%Y-%m-%d"),
            working_days=goal.working_days or [1, 2, 3, 4, 5, 6],
            target_date=today.strftime("%Y-%m-%d"),
            task_count=3,
            habit_context=get_habit_context_for_goal(db, user.id, goal.title, goal.category),
        )
        created_tasks = _create_tasks_from_data(db, goal, user, tasks_data, today)
        db.commit()
        for t in created_tasks:
            db.refresh(t)

    from app.schemas.goal import GoalResponse
    return {
        "goal": GoalResponse.model_validate(goal),
        "tasks": [TaskResponse.model_validate(t) for t in created_tasks],
        "ai_analysis": goal_data.get("analysis", ""),
    }


@router.post("/chat")
def ai_chat(
    data: ChatMessage,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """与 AI 助手对话 - 分析项目目标并生成详细任务建议"""
    goal_context = ""
    existing_tasks_info = ""

    if data.goal_id:
        goal = db.query(Goal).filter(Goal.id == data.goal_id, Goal.user_id == user.id).first()
        if goal:
            total_tasks = db.query(Task).filter(Task.goal_id == goal.id, Task.user_id == user.id).count()
            done_tasks = db.query(Task).filter(Task.goal_id == goal.id, Task.user_id == user.id, Task.status == "done").count()

            goal_context = (
                f"目标标题：{goal.title}\n"
                f"目标描述：{goal.description or '无'}\n"
                f"类别：{goal.category}\n"
                f"难度：{goal.intensity}\n"
                f"时间范围：{goal.start_date} ~ {goal.end_date}\n"
                f"进度：已完成 {done_tasks}/{total_tasks} 个任务" if total_tasks > 0 else ""
            )

            recent_tasks = db.query(Task).filter(
                Task.goal_id == goal.id, Task.user_id == user.id
            ).order_by(Task.created_at.desc()).limit(5).all()

            if recent_tasks:
                existing_tasks_info = "最近任务：\n" + "\n".join(
                    f"  - [{t.status}] {t.title} ({t.duration_min}min)"
                    for t in recent_tasks
                )

    reply = ai_chat_sync(
        user_message=data.message,
        goal_context=goal_context,
        existing_tasks=existing_tasks_info,
    )

    return {"reply": reply}


def _generate_batch(
    db: Session, goal, user, habit_context: str,
    date_from: str, date_to: str, daily_minutes: int,
):
    """批量生成日期范围内的任务"""
    working_days = goal.working_days or [1, 2, 3, 4, 5]

    tasks_data = generate_batch_tasks_sync(
        title=goal.title,
        description=goal.description,
        category=goal.category,
        intensity=goal.intensity,
        date_from=date_from,
        date_to=date_to,
        working_days=working_days,
        daily_minutes=daily_minutes,
        habit_context=habit_context,
    )

    if not tasks_data:
        raise HTTPException(status_code=400, detail="AI 未能生成任务计划")

    # 批量创建任务
    created_tasks = []
    for t in tasks_data:
        task_date_str = t.get("date", date_from)
        try:
            task_date = datetime.strptime(task_date_str, "%Y-%m-%d").date()
        except (ValueError, TypeError):
            task_date = datetime.strptime(date_from, "%Y-%m-%d").date()

        task = _single_task_from_dict(db, goal, user, t, task_date)
        db.add(task)
        created_tasks.append(task)

    db.commit()
    for t in created_tasks:
        db.refresh(t)

    # 统计每天的日期
    days_covered = set()
    for t in created_tasks:
        days_covered.add(str(t.date))

    return {
        "tasks": [TaskResponse.model_validate(t) for t in created_tasks],
        "date_from": date_from,
        "date_to": date_to,
        "goal_title": goal.title,
        "total_tasks": len(created_tasks),
        "days_covered": len(days_covered),
    }


def _parse_date(text: str) -> date:
    """解析自然语言日期"""
    from datetime import timedelta

    today = date.today()
    text = text.strip().lower()

    if text in ("今天", "today", "now"):
        return today
    if text in ("明天", "tomorrow"):
        return today + timedelta(days=1)
    if text in ("后天", "day after tomorrow"):
        return today + timedelta(days=2)

    import re
    match = re.match(r"(\d{4})-(\d{2})-(\d{2})", text)
    if match:
        return date(int(match.group(1)), int(match.group(2)), int(match.group(3)))

    match = re.match(r"(\d{1,2})月(\d{1,2})[日号]", text)
    if match:
        return date(today.year, int(match.group(1)), int(match.group(2)))

    return today
