"""
转职与奖励服务
- 完成任务 → 分配属性点
- 属性点累计 → 星级/等级晋升
- 同时更新6条职业线进度
"""
import math
from typing import Optional
from sqlalchemy.orm import Session
from datetime import datetime
from app.models.user_attributes import UserAttributes
from app.models.task_reward import TaskReward
from app.models.goal_completion_reward import GoalCompletionReward
from app.models.career import Career, CareerMilestone, CAREER_LINES, LEVEL_THRESHOLDS, LEVEL_NAMES

# 基础属性点 = 任务时长(分钟) × 强度系数
# 设计理念：简单任务几乎不给点，越难的单位时间收益越高（硬/易比 > 10x）
# easy: 完成简单任务主要为了习惯养成，属性奖励极少
# medium: 适中强度，正常收益
# hard: 高强度任务，高额回报，单位时间权重是easy的12倍
INTENSITY_MULTIPLIER = {
    "easy": 0.10,
    "medium": 0.40,
    "hard": 1.20,
}

# 高难度额外奖励倍率（hard任务在基础倍率之上再乘此系数）
HARD_DIFFICULTY_BONUS = 1.5

# 类别属性倾向（类别 → 主属性权重）
CATEGORY_WEIGHTS = {
    "fitness": {"strength": 0.4, "vitality": 0.3, "endurance": 0.3},
    "study": {"knowledge": 0.5, "wisdom": 0.3, "endurance": 0.2},
    "work": {"endurance": 0.3, "knowledge": 0.3, "charm": 0.2, "wisdom": 0.2},
    "creation": {"wisdom": 0.4, "charm": 0.3, "knowledge": 0.3},
    "reading": {"knowledge": 0.4, "wisdom": 0.4, "endurance": 0.2},
}

DEFAULT_WEIGHTS = {"strength": 0.2, "charm": 0.2, "vitality": 0.2, "knowledge": 0.2, "endurance": 0.1, "wisdom": 0.1}


def calculate_task_rewards(duration_min: int, goal_category: str, goal_intensity: str) -> dict:
    """根据任务信息计算应获得的属性点
    设计原则：
    - 简单任务：奖励极少（主要为了习惯养成）
    - 中等任务：正常收益
    - 困难任务：高额回报，单位时间权重远高于简单任务
    """
    multiplier = INTENSITY_MULTIPLIER.get(goal_intensity, 0.4)

    # hard任务额外加成
    bonus = HARD_DIFFICULTY_BONUS if goal_intensity == "hard" else 1.0

    base_points = duration_min * multiplier * bonus

    # 微随机浮动 ±10% 保持趣味性
    import random
    variance = random.uniform(0.90, 1.10)
    base_points *= variance

    weights = CATEGORY_WEIGHTS.get(goal_category, DEFAULT_WEIGHTS)

    # 先计算原始分布（允许为0）
    raw = {}
    total_raw = 0
    for attr, weight in weights.items():
        pts = round(base_points * weight)
        raw[attr] = pts
        total_raw += pts

    # 如果总和为0但基础点>0，至少给主属性1点
    if total_raw == 0 and base_points >= 0.5:
        # 找到权重最高的属性
        primary = max(weights, key=weights.get)
        raw[primary] = 1
        total_raw = 1

    # 如果总和为0且基础点极少(<0.5)，就真的不给点
    # 这意味着超短·简单任务的奖励趋近于0

    rewards = {}
    for attr, pts in raw.items():
        rewards[attr] = pts

    rewards["total_points"] = total_raw
    return rewards


def apply_task_reward(
    db: Session,
    task_id, user_id, goal_id,
    duration_min: int,
    goal_category: str,
    goal_intensity: str,
) -> dict:
    """完成任务后：计算奖励 → 保存TaskReward → 更新UserAttributes → 检查晋升"""
    # 1. 计算奖励
    reward = calculate_task_rewards(duration_min, goal_category, goal_intensity)

    # 2. 保存 TaskReward 记录
    task_reward = TaskReward(
        task_id=task_id,
        user_id=user_id,
        goal_id=goal_id,
        strength=reward.get("strength", 0),
        charm=reward.get("charm", 0),
        vitality=reward.get("vitality", 0),
        knowledge=reward.get("knowledge", 0),
        endurance=reward.get("endurance", 0),
        wisdom=reward.get("wisdom", 0),
        total_points=reward["total_points"],
    )
    db.add(task_reward)

    # 3. 更新用户属性
    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user_id).first()
    if not attrs:
        attrs = UserAttributes(user_id=user_id)
        db.add(attrs)

    for attr in ["strength", "charm", "vitality", "knowledge", "endurance", "wisdom"]:
        val = reward.get(attr, 0)
        current = getattr(attrs, attr) or 0
        setattr(attrs, attr, current + val)
    attrs.total_points = (attrs.total_points or 0) + reward["total_points"]

    db.flush()

    # 4. 检查所有职业线的晋升
    promotions = check_all_career_promotions(db, user_id)

    db.commit()

    return {
        "rewards": reward,
        "total_points": attrs.total_points,
        "promotions": promotions,
    }


def check_all_career_promotions(db: Session, user_id) -> list:
    """检查用户所有职业线的星级/等级晋升"""
    attrs = db.query(UserAttributes).filter(UserAttributes.user_id == user_id).first()
    if not attrs:
        return []

    promotions = []
    for code, info in CAREER_LINES.items():
        main_val = getattr(attrs, info["main_attr"], 0)
        sub_val = getattr(attrs, info["sub_attr"], 0)

        career = db.query(Career).filter(
            Career.user_id == user_id,
            Career.career_code == code,
        ).first()

        if not career:
            career = Career(
                user_id=user_id,
                career_code=code,
                main_attr_value=main_val,
                sub_attr_value=sub_val,
            )
            db.add(career)
            db.flush()

        # 更新累计属性
        career.main_attr_value = main_val
        career.sub_attr_value = sub_val
        career.tasks_completed = (career.tasks_completed or 0) + 1

        # 检查是否满足下一级
        next_level = career.level + 1
        while next_level < len(LEVEL_THRESHOLDS):
            threshold = LEVEL_THRESHOLDS[next_level]
            if main_val >= threshold:
                # 晋升等级
                prev_level = career.level
                career.level = next_level
                career.stars = 0  # 升1级重置星级

                milestone = CareerMilestone(
                    user_id=user_id,
                    career_code=code,
                    milestone_type="level_up",
                    from_level=prev_level,
                    to_level=next_level,
                    from_stars=0,
                    to_stars=0,
                    attr_at_time={
                        "main_attr": info["main_attr"],
                        "main_val": main_val,
                        "sub_attr": info["sub_attr"],
                        "sub_val": sub_val,
                    },
                )
                db.add(milestone)
                promotions.append({
                    "career_code": code,
                    "career_name": info["name"],
                    "type": "level_up",
                    "from": prev_level,
                    "to": next_level,
                    "name": LEVEL_NAMES[next_level],
                })
                next_level += 1
            else:
                break

        # 检查星级（每200点主属性1星）
        target_stars = min(main_val // 200, 4)
        while career.stars < target_stars:
            prev_stars = career.stars
            career.stars += 1
            milestone = CareerMilestone(
                user_id=user_id,
                career_code=code,
                milestone_type="star_up",
                from_stars=prev_stars,
                to_stars=career.stars,
                attr_at_time={
                    "main_attr": info["main_attr"],
                    "main_val": main_val,
                },
            )
            db.add(milestone)
            promotions.append({
                "career_code": code,
                "career_name": info["name"],
                "type": "star_up",
                "from": prev_stars,
                "to": career.stars,
            })

    return promotions


def get_career_progress(attrs: UserAttributes, career: Career) -> dict:
    """获取单个职业的完整进度信息"""
    info = CAREER_LINES.get(career.career_code, {})
    main_val = getattr(attrs, info.get("main_attr", "strength"), 0)

    level = career.level
    current_threshold = LEVEL_THRESHOLDS[level]
    next_threshold = LEVEL_THRESHOLDS[level + 1] if level + 1 < len(LEVEL_THRESHOLDS) else current_threshold

    progress = 1.0
    if next_threshold > current_threshold:
        progress = (main_val - current_threshold) / (next_threshold - current_threshold)

    return {
        "code": career.career_code,
        "name": info.get("name", career.career_code),
        "icon": info.get("icon", "❓"),
        "level": level,
        "level_name": LEVEL_NAMES[level] if level < len(LEVEL_NAMES) else "传说",
        "stars": career.stars,
        "main_attr": main_val,
        "main_attr_name": info.get("main_attr", ""),
        "sub_attr_name": info.get("sub_attr", ""),
        "next_level_at": next_threshold,
        "progress_pct": min(progress * 100, 100),
        "is_current": career.is_current,
        "tasks_completed": career.tasks_completed or 0,
    }


def get_goal_completion_bonus(attrs: UserAttributes) -> dict:
    """目标完成时的额外奖励（根据目标持续天数给bonus）"""
    bonus_mult = 1.0 + (attrs.total_points or 0) * 0.0001  # 每多10000点总属性额外+100%
    return {"bonus_multiplier": min(bonus_mult, 5.0)}
