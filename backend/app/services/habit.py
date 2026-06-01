"""习惯学习服务 - 从任务完成数据中学习用户的时间规律"""

import logging
import re
from typing import Optional, List
from datetime import datetime, time as time_type
from sqlalchemy.orm import Session
from sqlalchemy import func as sa_func

from app.models.habit import UserHabit
from app.models.task import Task
from app.models.goal import Goal

logger = logging.getLogger(__name__)

# ==================== 关键词提取 ====================

# 停用词（不提取为习惯关键词）
STOP_WORDS = {"的", "了", "在", "是", "我", "有", "和", "就", "不", "人", "都", "一",
              "个", "上", "也", "很", "到", "说", "要", "去", "你", "会", "着", "没有",
              "看", "好", "自己", "这", "他", "她", "它", "们", "做", "让", "给", "把"}

# 类别关键词映射（习惯推荐用）
CATEGORY_KEYWORDS = {
    "fitness": ["健身", "运动", "跑步", "锻炼", "瑜伽", "游泳", "训练", "力量", "有氧"],
    "health": ["健康", "饮食", "吃饭", "午餐", "晚餐", "早餐", "睡觉", "作息", "喝水"],
    "study": ["学习", "读书", "阅读", "复习", "课程", "考试", "研究", "论文", "代码"],
    "work": ["工作", "会议", "项目", "报告", "邮件", "任务", "开会", "方案", "客户"],
    "life": ["生活", "购物", "打扫", "家务", "买菜", "做饭", "遛狗", "洗衣"],
}

# 中文/英文分词用分隔符
WORD_SEPARATOR = re.compile(r"[\s\-_—/、，。；：！？""''【】《》（）()\[\]{}]+")


def _extract_keywords(text: str) -> List[str]:
    """从文本中提取有意义的习惯关键词"""
    if not text:
        return []
    # 按分隔符切分
    parts = WORD_SEPARATOR.split(text)
    keywords = []
    for part in parts:
        part = part.strip()
        if not part or len(part) < 2:  # 至少2个字符
            continue
        if part.lower() in STOP_WORDS:
            continue
        # 纯数字跳过
        if part.isdigit():
            continue
        keywords.append(part)
    return keywords


def _get_category_keywords(category: str, title: str) -> List[str]:
    """根据类别和标题生成额外的推荐关键词"""
    results = []
    # 从类别的预设关键词中匹配标题
    cat_keywords = CATEGORY_KEYWORDS.get(category, [])
    for kw in cat_keywords:
        if kw in title:
            results.append(kw)
    # 如果标题里有明确的时间相关词
    time_keywords = ["早起", "午休", "午睡", "午饭", "早餐", "晚餐", "宵夜", "下午茶",
                     "通勤", "上下班", "接送", "遛狗", "吃药", "打卡"]
    for kw in time_keywords:
        if kw in title:
            results.append(kw)
    return results


# ==================== 习惯学习 ====================


def learn_from_task(db: Session, task: Task, goal: Optional[Goal] = None):
    """从已完成的单个任务中学习习惯

    当任务标记为完成时调用此函数：
    1. 从任务标题和所属目标标题提取关键词
    2. 记录任务的开始时间和时长
    3. 合并/更新对应的习惯记录
    """
    if not task.start_time:
        return  # 没有时间的任务无法学习

    if task.status != "done":
        return  # 只从已完成任务学习

    if not goal:
        goal = db.query(Goal).filter(Goal.id == task.goal_id).first()
    if not goal:
        return

    # 提取关键词
    keywords = set()

    # 从任务标题提取
    for kw in _extract_keywords(task.title):
        keywords.add(kw)

    # 从目标标题提取
    for kw in _extract_keywords(goal.title):
        keywords.add(kw)

    # 从类别关键词表匹配
    for kw in _get_category_keywords(goal.category, task.title):
        keywords.add(kw)

    if not keywords:
        # 实在没有关键词时，用类别作为关键词
        keywords.add(goal.category)

    hour = task.start_time.hour
    minute = task.start_time.minute
    duration = task.duration_min or 30

    for keyword in keywords:
        _update_habit(
            db=db,
            user_id=task.user_id,
            keyword=keyword,
            goal_id=goal.id,
            category=goal.category,
            hour=hour,
            minute=minute,
            duration=duration,
        )

    db.commit()


def _update_habit(
    db: Session,
    user_id: str,
    keyword: str,
    goal_id: str,
    category: str,
    hour: int,
    minute: int,
    duration: int,
) -> bool:
    """更新或创建单个习惯记录（加权平均）"""
    user_id_str = str(user_id)
    goal_id_str = str(goal_id) if goal_id else None

    habit = db.query(UserHabit).filter(
        UserHabit.user_id == user_id_str,
        UserHabit.keyword == keyword,
    ).first()

    now = datetime.now()

    if habit:
        # 加权更新：新样本占 1/(n+1) 权重
        n = habit.sample_count
        new_n = n + 1

        # 加权平均：旧均值和新的采样混合
        # 时间的加权平均（先把时间转成分钟数）
        old_total_min = habit.typical_hour * 60 + habit.typical_minute
        new_total_min = hour * 60 + minute

        # 使用环形加权平均处理跨天问题（如 23:00 和 01:00 的平均应该是 00:00）
        # 简化处理：直接加权平均，因为时间差通常不会超过12小时
        avg_min = (old_total_min * n + new_total_min) / new_n
        habit.typical_hour = int(avg_min // 60) % 24
        habit.typical_minute = int(avg_min % 60)

        # 时长的加权平均
        habit.typical_duration_min = int(
            (habit.typical_duration_min * n + duration) / new_n
        )

        habit.sample_count = new_n
        habit.confidence = min(1.0, new_n / 5.0)  # 5次样本达到满置信度
        habit.last_used = now

    else:
        # 新建习惯
        habit = UserHabit(
            user_id=user_id_str,
            keyword=keyword,
            goal_id=goal_id_str,
            category=category,
            typical_hour=hour,
            typical_minute=minute,
            typical_duration_min=duration,
            confidence=0.2,  # 起始置信度
            sample_count=1,
            last_used=now,
        )
        db.add(habit)


# ==================== 习惯检索 ====================


def get_user_habits(db: Session, user_id: str, min_confidence: float = 0.3) -> List[dict]:
    """获取用户的所有已建立的习惯（按置信度降序）"""
    habits = db.query(UserHabit).filter(
        UserHabit.user_id == user_id,
        UserHabit.confidence >= min_confidence,
    ).order_by(UserHabit.confidence.desc(), UserHabit.sample_count.desc()).all()

    return [
        {
            "id": str(h.id),
            "keyword": h.keyword,
            "category": h.category,
            "typical_time": f"{h.typical_hour:02d}:{h.typical_minute:02d}",
            "typical_duration_min": h.typical_duration_min,
            "confidence": round(h.confidence, 2),
            "sample_count": h.sample_count,
            "last_used": h.last_used.isoformat() if h.last_used else None,
        }
        for h in habits
    ]


def get_habit_context_for_goal(
    db: Session, user_id: str, goal_title: str, goal_category: str
) -> str:
    """获取与目标相关的习惯上下文，用于 AI 提示

    返回格式化文本，如：
    「📊 用户习惯参考：
    - "午饭" → 通常在 12:00 开始，持续30分钟 (置信度: 0.8)
    - "健身" → 通常在 17:30 开始，持续60分钟 (置信度: 0.6)」
    """
    # 从目标标题提取关键词
    keywords = set()
    for kw in _extract_keywords(goal_title):
        keywords.add(kw)
    for kw in _get_category_keywords(goal_category, goal_title):
        keywords.add(kw)
    keywords.add(goal_category)

    if not keywords:
        return ""

    # 查找匹配的习惯
    matching_habits = db.query(UserHabit).filter(
        UserHabit.user_id == user_id,
        UserHabit.keyword.in_(list(keywords)),
        UserHabit.confidence >= 0.3,
    ).order_by(UserHabit.confidence.desc()).limit(5).all()

    if not matching_habits:
        return ""

    lines = ["📊 用户习惯参考（AI 将据此优化任务时间安排）："]
    for h in matching_habits:
        star = "⭐" * min(3, int(h.confidence * 3) + 1)
        lines.append(
            f"  - 「{h.keyword}」→ 通常在 {h.typical_hour:02d}:{h.typical_minute:02d} 开始，"
            f"持续{h.typical_duration_min}分钟 {star}"
        )

    return "\n".join(lines)


def suggest_timing_for_keywords(
    db: Session, user_id: str, keywords: List[str]
) -> Optional[dict]:
    """根据关键词建议最佳时间

    返回: {"start_time": "12:00", "duration_min": 30, "confidence": 0.8} 或 None
    """
    if not keywords:
        return None

    habits = db.query(UserHabit).filter(
        UserHabit.user_id == user_id,
        UserHabit.keyword.in_(keywords),
        UserHabit.confidence >= 0.2,
    ).order_by(UserHabit.confidence.desc()).all()

    if not habits:
        return None

    # 取置信度最高的
    best = habits[0]
    return {
        "start_time": f"{best.typical_hour:02d}:{best.typical_minute:02d}",
        "duration_min": best.typical_duration_min,
        "confidence": best.confidence,
        "keyword": best.keyword,
    }
