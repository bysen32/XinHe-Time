import { useState, useEffect, useCallback, useRef } from 'react';
import { Typography, Spin, Checkbox, Tag, message, Collapse, Empty, Badge } from 'antd';
import {
  ClockCircleOutlined,
  RightOutlined,
  DownOutlined,
  ExclamationCircleOutlined,
  SunOutlined,
  CloudOutlined,
  StarOutlined,
  FieldNumberOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../../api/client';
import TaskBottomSheet from '../../components/TaskBottomSheet/TaskBottomSheet';

const { Text } = Typography;

// ==================== 类型 ====================
interface RewardDetails {
  strength: number; charm: number; vitality: number;
  knowledge: number; endurance: number; wisdom: number;
  total_points: number;
}

interface Task {
  id: string; title: string; description?: string | null;
  date: string; start_time?: string; end_time?: string;
  status: string; goal_id: string; duration_min: number;
  sort_order: number; reward_details?: RewardDetails | null;
}

interface Goal {
  id: string; title: string; category: string; color?: string;
}

// ==================== 分组定义 ====================
interface TaskGroup {
  key: string;
  label: string;
  icon: React.ReactNode;
  tasks: Task[];
  color: string;
}

// ==================== 任务行组件 ====================
function TaskRow({
  task, goalMap, onToggle, onClick,
}: {
  task: Task; goalMap: Map<string, Goal>;
  onToggle: (t: Task) => void; onClick: (t: Task) => void;
}) {
  const goal = goalMap.get(task.goal_id);
  const goalColor = goal?.color || '#1677ff';
  const isDone = task.status === 'done';
  const timeStr = task.start_time
    ? task.end_time
      ? `${task.start_time.slice(0, 5)}-${task.end_time.slice(0, 5)}`
      : task.start_time.slice(0, 5)
    : null;

  return (
    <div
      onClick={() => !isDone && onClick(task)}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '10px 16px',
        background: isDone ? '#f9f9f9' : '#fff',
        borderBottom: '1px solid #f5f5f5',
        opacity: isDone ? 0.55 : 1,
        cursor: 'pointer',
        transition: 'background 0.15s',
        minHeight: 48,
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget as HTMLElement;
        el.style.background = '#f0f0f0';
        setTimeout(() => { el.style.background = isDone ? '#f9f9f9' : '#fff'; }, 100);
      }}
    >
      {/* Checkbox */}
      <div onClick={(e) => { e.stopPropagation(); onToggle(task); }}
        style={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}
      >
        <div style={{
          width: 20, height: 20, borderRadius: '50%',
          border: `2px solid ${isDone ? '#52c41a' : '#d9d9d9'}`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: isDone ? '#52c41a' : 'transparent',
          fontSize: 11, color: '#fff', fontWeight: 'bold',
          transition: 'all 0.15s',
        }}>
          {isDone ? '✓' : ''}
        </div>
      </div>

      {/* 左侧颜色条 */}
      <div style={{
        width: 3, height: 28, borderRadius: 2,
        background: goalColor, flexShrink: 0,
        opacity: isDone ? 0.4 : 1,
      }} />

      {/* 内容 */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={{
            fontSize: 15,
            color: isDone ? '#bbb' : '#333',
            textDecoration: isDone ? 'line-through' : 'none',
            display: 'block',
            lineHeight: '22px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {task.title}
        </Text>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
          {goal && (
            <Tag
              color={goal.color || 'blue'}
              style={{ margin: 0, fontSize: 10, lineHeight: '16px', padding: '0 4px', borderRadius: 3 }}
            >
              {goal.title.slice(0, 8)}
            </Tag>
          )}
          {timeStr && (
            <span style={{ fontSize: 11, color: '#999', display: 'inline-flex', alignItems: 'center', gap: 2 }}>
              <ClockCircleOutlined style={{ fontSize: 10 }} />
              {timeStr}
            </span>
          )}
        </div>
      </div>

      {/* 奖励点数 */}
      {isDone && task.reward_details && task.reward_details.total_points > 0 && (
        <Tag color="gold" style={{ margin: 0, fontSize: 10, flexShrink: 0 }}>
          ⭐+{task.reward_details.total_points}
        </Tag>
      )}
    </div>
  );
}

// ==================== 分组图标 ====================
function GroupIcon({ type, color }: { type: string; color: string }) {
  const iconMap: Record<string, React.ReactNode> = {
    overdue: <ExclamationCircleOutlined style={{ color }} />,
    today: <SunOutlined style={{ color }} />,
    tomorrow: <CloudOutlined style={{ color }} />,
    next7: <StarOutlined style={{ color }} />,
    future: <FieldNumberOutlined style={{ color }} />,
  };
  return <span style={{ fontSize: 16 }}>{iconMap[type] || <RightOutlined />}</span>;
}

// ==================== 主页面 ====================
export default function TodayPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const goalMap = new Map(goals.map(g => [g.id, g]));

  // ==================== 加载数据 ====================
  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const today = dayjs();
      const from = today.subtract(7, 'day').format('YYYY-MM-DD'); // 拿过期任务
      const to = today.add(30, 'day').format('YYYY-MM-DD');       // 未来30天
      const [{ data: tasksData }, { data: goalsData }] = await Promise.all([
        api.get('/tasks', { params: { date_from: from, date_to: to } }),
        api.get('/goals'),
      ]);
      setTasks(Array.isArray(tasksData) ? tasksData : []);
      setGoals(Array.isArray(goalsData) ? goalsData : []);
    } catch (e) {
      message.error('加载任务失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ==================== 切换完成状态 ====================
  const handleToggle = useCallback(async (task: Task) => {
    const newStatus = task.status === 'done' ? 'pending' : 'done';
    try {
      if (newStatus === 'done') {
        await api.post(`/tasks/${task.id}/done`);
      } else {
        await api.patch(`/tasks/${task.id}`, { status: 'pending' });
      }
      // 乐观更新
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: newStatus } : t));
      if (newStatus === 'done') {
        // 刷新以获取奖励数据
        setTimeout(fetchData, 300);
      }
    } catch {
      message.error('更新失败');
    }
  }, [fetchData]);

  // ==================== 智能分组 ====================
  const today = dayjs().format('YYYY-MM-DD');
  const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
  const next7End = dayjs().add(7, 'day').format('YYYY-MM-DD');

  const groups: TaskGroup[] = [];

  // 过期
  const overdueTasks = tasks.filter(t => t.date < today && t.status !== 'done');
  if (overdueTasks.length > 0) {
    groups.push({
      key: 'overdue', label: `过期 (${overdueTasks.length})`,
      icon: <GroupIcon type="overdue" color="#ff4d4f" />,
      tasks: overdueTasks, color: '#ff4d4f',
    });
  }

  // 今天
  const todayTasks = tasks.filter(t => t.date === today && t.status !== 'done');
  if (todayTasks.length > 0) {
    groups.push({
      key: 'today', label: `今天 ${dayjs().format('M月D日')} (${todayTasks.length})`,
      icon: <GroupIcon type="today" color="#faad14" />,
      tasks: todayTasks, color: '#faad14',
    });
  }

  // 明天
  const tomorrowTasks = tasks.filter(t => t.date === tomorrow && t.status !== 'done');
  if (tomorrowTasks.length > 0) {
    groups.push({
      key: 'tomorrow', label: `明天 (${tomorrowTasks.length})`,
      icon: <GroupIcon type="tomorrow" color="#1677ff" />,
      tasks: tomorrowTasks, color: '#1677ff',
    });
  }

  // 未来7天
  const next7Tasks = tasks.filter(
    t => t.date > tomorrow && t.date <= next7End && t.status !== 'done'
  );
  if (next7Tasks.length > 0) {
    groups.push({
      key: 'next7', label: `未来7天 (${next7Tasks.length})`,
      icon: <GroupIcon type="next7" color="#722ed1" />,
      tasks: next7Tasks, color: '#722ed1',
    });
  }

  // 更久
  const futureTasks = tasks.filter(t => t.date > next7End && t.status !== 'done');
  if (futureTasks.length > 0) {
    groups.push({
      key: 'future', label: `更久 (${futureTasks.length})`,
      icon: <GroupIcon type="future" color="#13c2c2" />,
      tasks: futureTasks, color: '#13c2c2',
    });
  }

  // 已完成
  const doneTasks = tasks.filter(t => t.status === 'done');
  if (doneTasks.length > 0) {
    groups.push({
      key: 'done', label: `已完成 (${doneTasks.length})`,
      icon: <Text style={{ fontSize: 14, color: '#52c41a' }}>✓</Text>,
      tasks: doneTasks, color: '#52c41a',
    });
  }

  // ==================== 切换分组折叠 ====================
  const toggleGroup = (key: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  // ==================== 空状态 ====================
  const pendingTasksCount = tasks.filter(t => t.status !== 'done').length;

  return (
    <div ref={containerRef} style={{ background: '#f5f5f5', minHeight: '100vh' }}>
      {/* 日期头部 */}
      <div style={{
        padding: '16px 16px 8px',
        background: '#fff',
        borderBottom: '1px solid #f0f0f0',
      }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <Text style={{ fontSize: 24, fontWeight: 700, color: '#333' }}>
            {dayjs().format('D')}
          </Text>
          <Text style={{ fontSize: 15, color: '#666' }}>
            {dayjs().format('dddd')}
          </Text>
          <Text style={{ fontSize: 13, color: '#999', marginLeft: 'auto' }}>
            {dayjs().format('M月D日')}
          </Text>
        </div>
        {/* 问候语 */}
        {pendingTasksCount > 0 ? (
          <Text style={{ fontSize: 13, color: '#888', marginTop: 2, display: 'block' }}>
            ☀️ 早安！今天有 <Text strong style={{ color: '#1677ff' }}>{todayTasks.length}</Text> 个任务待完成
          </Text>
        ) : (
          <Text style={{ fontSize: 13, color: '#888', marginTop: 2, display: 'block' }}>
            🎉 今天没有待办任务，放松一下吧！
          </Text>
        )}
      </div>

      {/* 任务列表 */}
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}>
          <Spin />
        </div>
      ) : groups.length === 0 ? (
        <div style={{ padding: 48 }}>
          <Empty description="暂无任务，点击右下角+号添加" />
        </div>
      ) : (
        <div style={{ marginTop: 8 }}>
          {groups.map(group => {
            const isCollapsed = collapsedGroups.has(group.key);
            return (
              <div key={group.key} style={{ marginBottom: 8, background: '#fff', borderRadius: 0 }}>
                {/* 分组标题 */}
                <div
                  onClick={() => toggleGroup(group.key)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    padding: '12px 16px',
                    cursor: 'pointer',
                    borderBottom: isCollapsed ? 'none' : '1px solid #f5f5f5',
                    background: '#fafafa',
                  }}
                >
                  {group.icon}
                  <Text strong style={{ fontSize: 14, color: group.color || '#333', flex: 1 }}>
                    {group.label}
                  </Text>
                  <RightOutlined
                    style={{
                      fontSize: 12,
                      color: '#bbb',
                      transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)',
                      transition: 'transform 0.2s',
                    }}
                  />
                </div>
                {/* 任务列表 */}
                {!isCollapsed && group.tasks.map(task => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    goalMap={goalMap}
                    onToggle={handleToggle}
                    onClick={(t) => { setSelectedTask(t); setSheetVisible(true); }}
                  />
                ))}
              </div>
            );
          })}
        </div>
      )}
      {/* 底部弹窗 */}
      <TaskBottomSheet
        visible={sheetVisible}
        task={selectedTask}
        goals={goals}
        onClose={() => { setSheetVisible(false); setSelectedTask(null); }}
        onUpdate={fetchData}
      />
    </div>
  );
}
