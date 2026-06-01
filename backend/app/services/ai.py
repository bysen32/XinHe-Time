"""AI 服务 - 调用 DeepSeek API 生成任务和分配奖励"""
import json
import logging
import re
from typing import Optional, List
from httpx import AsyncClient, Client
from app.config import settings

logger = logging.getLogger(__name__)

# DeepSeek API endpoint
DEEPSEEK_API_URL = "https://api.deepseek.com/v1/chat/completions"

# 系统提示词 - 任务生成
TASK_GENERATION_PROMPT = """你是一个专业的任务规划助手。根据用户设定的目标，生成详细、可执行的每日任务。

用户的目标信息：
- 标题：{title}
- 描述：{description}
- 类别：{category}
- 强度：{intensity}（easy=轻松, medium=中等, hard=困难）
- 时间范围：{start_date} 到 {end_date}
- 工作日：{working_days}（1=周一, 7=周日）

请为 {date} 这天生成 {task_count} 个任务。
要求：
1. 任务具体可执行，不能太笼统
2. 每个任务有合理的时长（15-120分钟）
3. 任务之间要连贯，形成当天的执行计划
4. 强度越高，任务难度和时间越长
5. **重要：给每个任务分配合理的开始时间（start_time），任务之间不要重叠**
6. **参考用户习惯安排时间**（如用户习惯12点午饭，则午餐任务安排在12:00左右）

{habit_context}

{user_extra}

以 JSON 数组返回，每个元素包含：
- title: 任务标题
- description: 简短描述（可选）
- duration_min: 预估分钟数
- start_time: 开始时间（格式 "HH:MM"，如 "09:00"）
"""

# 批量范围生成提示词
BATCH_TASK_PROMPT = """你是一个智能项目规划助手。用户有一个目标，需要在指定时间范围内完成。

【用户目标】
标题：{title}
描述：{description}
类别：{category}
强度：{intensity}

【时间约束】
日期范围：{date_from} ~ {date_to}
工作日：{working_days}（1=周一, 7=周日）
每天可用时间：{daily_minutes} 分钟

【要求】
1. 根据目标的工作量，合理分配到日期范围内的每个工作日
2. 每个工作日分配的任务总时长不超过 {daily_minutes} 分钟
3. 考虑任务的先后依赖关系，同一天的任务时间不要重叠
4. 为每个任务指定具体的日期和开始时间
5. 将大目标拆解成具体的、可执行的小任务（每个 15-90 分钟）
6. 任务标题要具体，如"学习第3章：神经网络"而不是泛泛的"学习"
7. 合理利用每天的时间，让每天的安排充实但不赶
8. 任务总量要匹配目标范围的天数 × 每日可用时间

{habit_context}

以 JSON 数组返回，每个元素包含：
- date: 日期（格式 "YYYY-MM-DD"）
- title: 任务标题（具体可执行）
- description: 简短描述（可选）
- duration_min: 预估分钟数
- start_time: 开始时间（格式 "HH:MM"，如 "09:00"）

请确保输出高覆盖——根据总工作量合理分配，不要遗漏重要的子目标。"""


def generate_tasks_sync(
    title: str,
    description: Optional[str],
    category: str,
    intensity: str,
    start_date: str,
    end_date: str,
    working_days: List[int],
    target_date: str,
    task_count: int = 3,
    habit_context: str = "",
    user_message: str = "",
) -> List[dict]:
    """同步调用 DeepSeek 生成每日任务"""
    if not settings.AI_API_KEY:
        # 无 API key 时返回默认模板任务
        return _default_tasks(title, intensity, task_count, habit_context)

    user_extra = f"\n用户的额外要求：\n{user_message}\n" if user_message else ""

    prompt = TASK_GENERATION_PROMPT.format(
        title=title,
        description=description or "无",
        category=category,
        intensity=intensity,
        start_date=start_date,
        end_date=end_date,
        working_days=working_days,
        date=target_date,
        task_count=task_count,
        habit_context=habit_context,
        user_extra=user_extra,
    )

    try:
        with Client(timeout=30) as client:
            resp = client.post(
                DEEPSEEK_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个专业的任务规划助手，请用 JSON 格式返回任务列表。"},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.7,
                    "max_tokens": 2000,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]

            # 尝试从返回中提取 JSON
            json_start = content.find("[")
            json_end = content.rfind("]") + 1
            if json_start >= 0 and json_end > json_start:
                tasks = json.loads(content[json_start:json_end])
            else:
                tasks = json.loads(content)

            return tasks
    except Exception as e:
        logger.error(f"AI 任务生成失败: {e}")
        return _default_tasks(title, intensity, task_count)


def generate_batch_tasks_sync(
    title: str,
    description: Optional[str],
    category: str,
    intensity: str,
    date_from: str,
    date_to: str,
    working_days: List[int],
    daily_minutes: int,
    habit_context: str = "",
) -> List[dict]:
    """调用 AI 为整个日期范围生成批量任务"""
    if not settings.AI_API_KEY:
        return _default_batch_tasks(title, intensity, date_from, date_to, working_days, daily_minutes)

    prompt = BATCH_TASK_PROMPT.format(
        title=title,
        description=description or "无",
        category=category,
        intensity=intensity,
        date_from=date_from,
        date_to=date_to,
        working_days=working_days,
        daily_minutes=daily_minutes,
        habit_context=habit_context,
    )

    try:
        with Client(timeout=60) as client:
            resp = client.post(
                DEEPSEEK_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个专业的项目规划助手，请用 JSON 格式返回多日任务计划。"},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.7,
                    "max_tokens": 4000,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]

            json_start = content.find("[")
            json_end = content.rfind("]") + 1
            if json_start >= 0 and json_end > json_start:
                tasks = json.loads(content[json_start:json_end])
            else:
                tasks = json.loads(content)

            return tasks
    except Exception as e:
        logger.error(f"AI 批量任务生成失败: {e}")
        return _default_batch_tasks(title, intensity, date_from, date_to, working_days, daily_minutes)


def _default_batch_tasks(title: str, intensity: str, date_from: str, date_to: str,
                         working_days: List[int], daily_minutes: int) -> List[dict]:
    """AI 不可用时返回默认模板批量任务"""
    from datetime import datetime, timedelta

    duration_map = {"easy": 25, "medium": 35, "hard": 50}
    base_min = duration_map.get(intensity, 35)
    tasks_per_day = max(1, daily_minutes // base_min)

    start = datetime.strptime(date_from, "%Y-%m-%d").date()
    end = datetime.strptime(date_to, "%Y-%m-%d").date()

    tasks = []
    current = start
    task_num = 0
    while current <= end:
        dow = current.isoweekday()
        if dow in working_days:
            hour = 9
            minute = 0
            for i in range(tasks_per_day):
                dur = base_min + (i * 5)
                if dur > daily_minutes // tasks_per_day + 10:
                    dur = max(15, daily_minutes // tasks_per_day)
                start_str = f"{hour:02d}:{minute:02d}"
                task_num += 1
                tasks.append({
                    "date": current.strftime("%Y-%m-%d"),
                    "title": f"{title} - 任务{task_num}",
                    "description": "",
                    "duration_min": dur,
                    "start_time": start_str,
                })
                minute += dur + 10
                if minute >= 60:
                    hour += minute // 60
                    minute = minute % 60
                    if hour >= 18:
                        break
        current += timedelta(days=1)

    return tasks


def _default_tasks(title: str, intensity: str, count: int, habit_context: str = "") -> List[dict]:
    """AI 不可用时返回默认模板任务（含时间安排），识别 habit_context 做智能安排"""
    duration_map = {"easy": 20, "medium": 30, "hard": 45}
    base_min = duration_map.get(intensity, 30)

    # 尝试从 habit_context 解析习惯时间
    habit_slots = []
    if habit_context:
        for line in habit_context.split("\n"):
            m = re.search(r'[「""](.+?)[」""]→ 通常在 (\d+):(\d+) 开始.*持续(\d+)分钟', line)
            if m:
                habit_slots.append({
                    "keyword": m.group(1),
                    "hour": int(m.group(2)),
                    "minute": int(m.group(3)),
                    "duration": int(m.group(4)),
                })

    tasks = []
    occupied = []  # [(start_min, end_min), ...]
    hour = 9
    minute = 0

    # 如果有习惯槽位，优先使用
    used_keywords = set()
    for slot in habit_slots:
        start_min = slot["hour"] * 60 + slot["minute"]
        end_min = start_min + slot["duration"]
        # 检查是否与已占用冲突
        conflict = any(
            not (end_min <= os or start_min >= oe)
            for os, oe in occupied
        )
        if not conflict and slot["keyword"] not in used_keywords:
            tasks.append({
                "title": f"{title} - {slot['keyword']}",
                "description": f"基于你的习惯安排在{slot['hour']:02d}:{slot['minute']:02d}",
                "duration_min": slot["duration"],
                "start_time": f"{slot['hour']:02d}:{slot['minute']:02d}",
            })
            occupied.append((start_min, end_min))
            used_keywords.add(slot["keyword"])

    # 补充剩余任务
    for i in range(count):
        if len(tasks) >= count:
            break
        # 查找下一个空闲时间段
        while True:
            start_min = hour * 60 + minute
            dur = base_min + i * 5
            end_min = start_min + dur
            conflict = any(
                not (end_min <= os or start_min >= oe)
                for os, oe in occupied
            )
            if not conflict:
                break
            # 往后挪10分钟重试
            minute += 10
            if minute >= 60:
                hour += 1
                minute = 0
                if hour >= 24:
                    hour = 9
                    minute = 0

        start = f"{hour:02d}:{minute:02d}"
        tasks.append({
            "title": f"{title} - 任务{i+1}",
            "description": f"今日第{i+1}项任务",
            "duration_min": dur,
            "start_time": start,
        })
        occupied.append((start_min, start_min + dur))
        minute += dur + 10
        if minute >= 60:
            hour += minute // 60
            minute = minute % 60
            if hour >= 24:
                hour = 9
                minute = 0

    return tasks


CREATE_GOAL_PROMPT = """你是一个智能目标规划助手。根据用户的一句话描述，帮他创建一个结构化的目标。

要求返回 JSON 格式，包含以下字段：
- title: 目标标题（简洁有力，10个字以内）
- description: 目标详细描述（2-3句话，说明具体要做什么）
- category: 分类（fitness=健身, study=学习, work=工作, creation=创作, reading=阅读, life=生活, health=健康, finance=理财, other=其他）
- intensity: 强度（easy=轻松每天1-2个任务, medium=适中每天2-4个任务, hard=高强每天4-6个任务）
- duration_days: 预计完成天数（数字）
- color: 颜色十六进制码（根据类别选择合适的颜色）
- working_days: 每周工作日数组（1=周一...7=周日）
- auto_generate_tasks: 是否自动生成今日任务（布尔值）
- analysis: 简短分析说明（告诉用户AI帮他规划了什么，50字以内）

用户输入：{user_message}

只需要返回 JSON，不要其他文字。
"""


def ai_create_goal_sync(user_message: str) -> dict:
    """调用 DeepSeek 将用户描述解析为目标结构"""
    if not settings.AI_API_KEY:
        return {
            "title": user_message[:20],
            "description": user_message,
            "category": "study",
            "intensity": "medium",
            "duration_days": 30,
            "color": "#2196F3",
            "working_days": [1, 2, 3, 4, 5, 6],
            "auto_generate_tasks": True,
            "analysis": "已根据你的描述创建学习目标",
        }

    prompt = CREATE_GOAL_PROMPT.format(user_message=user_message)

    try:
        with Client(timeout=30) as client:
            resp = client.post(
                DEEPSEEK_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个目标规划助手，只返回 JSON 格式数据。"},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.5,
                    "max_tokens": 1000,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"].strip()

            # 提取 JSON
            json_start = content.find("{")
            json_end = content.rfind("}") + 1
            if json_start >= 0 and json_end > json_start:
                return json.loads(content[json_start:json_end])
            return json.loads(content)
    except Exception as e:
        logger.error(f"AI 目标创建失败: {e}")
        return {
            "title": user_message[:20],
            "description": user_message,
            "category": "study",
            "intensity": "medium",
            "duration_days": 30,
            "color": "#2196F3",
            "working_days": [1, 2, 3, 4, 5, 6],
            "auto_generate_tasks": True,
            "analysis": f"已根据你的描述创建目标：「{user_message[:30]}」",
        }


CHAT_SYSTEM_PROMPT = """你是一个智能项目管理助手，帮助用户分析项目目标并生成详细可行的执行建议。

当用户提出项目需求或困惑时，你应该：
1. 分析用户当前的项目/学习目标状态
2. 将大目标拆解为具体的、可执行的步骤
3. 给出时间分配建议和优先级排序
4. 指出可能遇到的难点和应对策略

回复要求：
- 使用中文，清晰有条理
- 每个建议都具体可执行，避免空话
- 可以建议使用AI任务生成功能来创建每日任务
- 保持积极鼓励的语气

{goal_context}

{existing_tasks}
"""


def ai_chat_sync(
    user_message: str,
    goal_context: str = "",
    existing_tasks: str = "",
) -> str:
    """调用 DeepSeek 进行智能对话分析"""
    if not settings.AI_API_KEY:
        return (
            "🤖 **AI 助手分析结果**\n\n"
            f"收到你的消息：{user_message}\n\n"
            "💡 提示：当前未配置 AI API Key，以下是我的人工分析建议：\n"
            f"{'你正在学习/完成的目标：' + goal_context if goal_context else ''}\n"
            "建议先明确你的具体目标，然后使用「AI生成任务」功能自动规划每日任务。"
        )

    system_prompt = CHAT_SYSTEM_PROMPT.format(
        goal_context=f"当前目标信息：\n{goal_context}" if goal_context else "用户没有关联特定目标，请根据其提问给出通用建议。",
        existing_tasks=f"已有任务进度：\n{existing_tasks}" if existing_tasks else "",
    )

    try:
        with Client(timeout=30) as client:
            resp = client.post(
                DEEPSEEK_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": system_prompt},
                        {"role": "user", "content": user_message},
                    ],
                    "temperature": 0.7,
                    "max_tokens": 2000,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            return data["choices"][0]["message"]["content"].strip()
    except Exception as e:
        logger.error(f"AI 对话失败: {e}")
        return f"🤖 抱歉，AI 暂时无法回复。请稍后再试。\n\n你的消息：{user_message}"


# 异步版本
async def generate_tasks_async(
    title: str,
    description: Optional[str],
    category: str,
    intensity: str,
    start_date: str,
    end_date: str,
    working_days: List[int],
    target_date: str,
    task_count: int = 3,
    habit_context: str = "",
) -> List[dict]:
    """异步调用 DeepSeek 生成每日任务"""
    if not settings.AI_API_KEY:
        return _default_tasks(title, intensity, task_count, habit_context)

    prompt = TASK_GENERATION_PROMPT.format(
        title=title,
        description=description or "无",
        category=category,
        intensity=intensity,
        start_date=start_date,
        end_date=end_date,
        working_days=working_days,
        date=target_date,
        task_count=task_count,
        habit_context=habit_context,
    )

    try:
        async with AsyncClient(timeout=30) as client:
            resp = await client.post(
                DEEPSEEK_API_URL,
                headers={
                    "Authorization": f"Bearer {settings.AI_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "model": settings.AI_MODEL,
                    "messages": [
                        {"role": "system", "content": "你是一个专业的任务规划助手，请用 JSON 格式返回任务列表。"},
                        {"role": "user", "content": prompt},
                    ],
                    "temperature": 0.7,
                    "max_tokens": 2000,
                },
            )
            resp.raise_for_status()
            data = resp.json()
            content = data["choices"][0]["message"]["content"]

            json_start = content.find("[")
            json_end = content.rfind("]") + 1
            if json_start >= 0 and json_end > json_start:
                tasks = json.loads(content[json_start:json_end])
            else:
                tasks = json.loads(content)

            return tasks
    except Exception as e:
            logger.error(f"AI 任务生成失败: {e}")
            return _default_tasks(title, intensity, task_count)
