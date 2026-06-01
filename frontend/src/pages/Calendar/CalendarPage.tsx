import { useState, useEffect, useCallback } from 'react';
import { Typography, Spin, Tag, message, Segmented, Empty } from 'antd';
import { LeftOutlined, RightOutlined, ClockCircleOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import weekday from 'dayjs/plugin/weekday';
import api from '../../api/client';
import TaskBottomSheet from '../../components/TaskBottomSheet/TaskBottomSheet';

dayjs.extend(weekday);

const { Text } = Typography;

// ==================== 常量 ====================
const HOUR_HEIGHT = 60; // 每小时的像素高度
const HOURS = Array.from({ length: 24 }, (_, i) => i);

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

// ==================== 重叠布局算法 ====================
function layoutOverlapping(tasks: Task[]): { columns: number; getCol: (id: string) => number } {
  const spans = tasks.map(t => {
    const [sh, sm] = (t.start_time || '00:00').split(':').map(Number);
    const [eh, em] = (t.end_time || t.start_time || '00:00').split(':').map(Number);
    return { id: t.id, start: sh * 60 + sm, end: eh * 60 + em };
  });
  spans.sort((a, b) => a.start - b.start || (b.end - b.start) - (a.end - a.start));
  const map = new Map<string, number>();
  const ends: number[] = [];
  for (const s of spans) {
    let col = ends.findIndex(e => e <= s.start);
    if (col === -1) { col = ends.length; ends.push(0); }
    map.set(s.id, col);
    ends[col] = s.end;
  }
  return { columns: ends.length, getCol: (id: string) => map.get(id) || 0 };
}

// ==================== 通用任务行 ====================
function TaskCheckbox({ done, onToggle }: { done: boolean; onToggle: () => void }) {
  return (
    <div onClick={(e) => { e.stopPropagation(); onToggle(); }}
      style={{ display: 'flex', alignItems: 'center', flexShrink: 0, padding: 4 }}>
      <div style={{
        width: 18, height: 18, borderRadius: '50%',
        border: `2px solid ${done ? '#52c41a' : '#d9d9d9'}`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        background: done ? '#52c41a' : 'transparent',
        fontSize: 10, color: '#fff', fontWeight: 'bold',
        transition: 'all 0.15s',
      }}>{done ? '✓' : ''}</div>
    </div>
  );
}

function TaskRow({ task, goalMap, onToggle, onClick }: {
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
    <div onClick={() => !isDone && onClick(task)}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        padding: '8px 0', borderBottom: '1px solid #f5f5f5',
        opacity: isDone ? 0.55 : 1, cursor: 'pointer', minHeight: 40,
      }}>
      <TaskCheckbox done={isDone} onToggle={() => onToggle(task)} />
      <div style={{ width: 3, height: 24, borderRadius: 2, background: goalColor, flexShrink: 0, opacity: isDone ? 0.4 : 1 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <Text style={{
          fontSize: 14, color: isDone ? '#bbb' : '#333',
          textDecoration: isDone ? 'line-through' : 'none',
          display: 'block', lineHeight: '20px',
          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>{task.title}</Text>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginTop: 1 }}>
          {timeStr && <span style={{ fontSize: 10, color: '#999' }}>⏰ {timeStr}</span>}
          {goal && <Tag color={goal.color || 'blue'} style={{ margin: 0, fontSize: 9, lineHeight: '14px', padding: '0 3px' }}>{goal.title.slice(0, 6)}</Tag>}
        </div>
      </div>
      {isDone && task.reward_details?.total_points ? (
        <Tag color="gold" style={{ margin: 0, fontSize: 10, flexShrink: 0 }}>⭐+{task.reward_details.total_points}</Tag>
      ) : null}
    </div>
  );
}

// ==================== 日视图：垂直时间轴 ====================
function DayView({ tasks, goals, onToggle, onTaskClick }: {
  tasks: Task[]; goals: Goal[];
  onToggle: (t: Task) => void; onTaskClick: (t: Task) => void;
}) {
  const goalMap = new Map(goals.map(g => [g.id, g]));
  const withTime = tasks.filter(t => t.start_time);
  const noTime = tasks.filter(t => !t.start_time);

  const { columns, getCol } = layoutOverlapping(withTime);

  return (
    <div style={{ position: 'relative', minHeight: 24 * HOUR_HEIGHT }}>
      {/* 时间轴 */}
      {HOURS.map(h => (
        <div key={h} style={{
          position: 'absolute', left: 0, right: 0, top: h * HOUR_HEIGHT,
          height: HOUR_HEIGHT, borderTop: '1px solid #f0f0f0',
          display: 'flex', alignItems: 'flex-start', paddingTop: 2,
        }}>
          <Text style={{
            width: 40, fontSize: 11, color: '#bbb', textAlign: 'right',
            paddingRight: 6, flexShrink: 0, lineHeight: '14px',
          }}>
            {String(h).padStart(2, '0')}:00
          </Text>
        </div>
      ))}

      {/* 有时间任务 */}
      {withTime.map(task => {
        const [sh, sm] = (task.start_time || '00:00').split(':').map(Number);
        const [eh, em] = (task.end_time || task.start_time || '00:00').split(':').map(Number);
        const top = (sh * 60 + sm) / 60 * HOUR_HEIGHT;
        const height = Math.max(((eh * 60 + em) - (sh * 60 + sm)) / 60 * HOUR_HEIGHT, 20);
        const goal = goalMap.get(task.goal_id);
        const col = getCol(task.id);
        const colWidth = `calc((100% - 44px) / ${columns})`;
        const isDone = task.status === 'done';

        return (
          <div key={task.id} onClick={() => !isDone && onTaskClick(task)}
            style={{
              position: 'absolute', left: `calc(44px + ${col} * (100% - 44px) / ${columns})`,
              width: colWidth, top, height, minHeight: 22,
              background: isDone ? '#f6ffed' : (goal?.color ? goal.color + '15' : '#e6f4ff'),
              borderLeft: `3px solid ${goal?.color || '#1677ff'}`,
              borderRadius: 4, padding: '2px 6px', cursor: 'pointer',
              opacity: isDone ? 0.5 : 1, overflow: 'hidden',
              display: 'flex', flexDirection: 'column',
              boxSizing: 'border-box',
            }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <Text style={{
                fontSize: 12, fontWeight: 600, color: isDone ? '#bbb' : '#333',
                textDecoration: isDone ? 'line-through' : 'none',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1,
              }}>{task.title}</Text>
              <TaskCheckbox done={isDone} onToggle={() => onToggle(task)} />
            </div>
            <Text style={{ fontSize: 10, color: '#888' }}>
              {task.start_time?.slice(0, 5)}-{task.end_time?.slice(0, 5)}
            </Text>
          </div>
        );
      })}

      {/* 无时间任务 */}
      {noTime.length > 0 && (
        <div style={{ position: 'absolute', left: 44, top: 24 * HOUR_HEIGHT + 8, right: 0 }}>
          <Text style={{ fontSize: 12, color: '#999' }}>📋 未安排时间 ({noTime.length})</Text>
          {noTime.map(task => (
            <TaskRow key={task.id} task={task} goalMap={goalMap} onToggle={onToggle} onClick={onTaskClick} />
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== 多日视图 ====================
function MultiDayView({ tasks, goals, startDate, dayCount, onToggle, onTaskClick }: {
  tasks: Task[]; goals: Goal[]; startDate: dayjs.Dayjs; dayCount: number;
  onToggle: (t: Task) => void; onTaskClick: (t: Task) => void;
}) {
  const goalMap = new Map(goals.map(g => [g.id, g]));
  const days = Array.from({ length: dayCount }, (_, i) => startDate.add(i, 'day'));

  return (
    <div style={{ display: 'flex', gap: 6 }}>
      {days.map(day => {
        const dateStr = day.format('YYYY-MM-DD');
        const dayTasks = tasks.filter(t => t.date === dateStr && t.status !== 'done');
        const isToday = dateStr === dayjs().format('YYYY-MM-DD');
        return (
          <div key={dateStr} style={{ flex: 1, minWidth: 0 }}>
            <div style={{
              textAlign: 'center', padding: '6px 0', marginBottom: 4,
              background: isToday ? '#e6f4ff' : '#fafafa', borderRadius: 6,
            }}>
              <Text style={{ fontSize: 12, color: '#666' }}>{day.format('dd')}</Text>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', margin: '2px auto',
                background: isToday ? '#1677ff' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Text style={{ fontSize: 14, fontWeight: 600, color: isToday ? '#fff' : '#333' }}>
                  {day.format('D')}
                </Text>
              </div>
            </div>
            {dayTasks.slice(0, 4).map(task => (
              <div key={task.id} onClick={() => onTaskClick(task)}
                style={{
                  padding: '3px 6px', marginBottom: 3,
                  background: (goalMap.get(task.goal_id)?.color || '#1677ff') + '15',
                  borderLeft: `2px solid ${goalMap.get(task.goal_id)?.color || '#1677ff'}`,
                  borderRadius: 3, cursor: 'pointer', fontSize: 11,
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                {task.title}
              </div>
            ))}
            {dayTasks.length > 4 && (
              <Text style={{ fontSize: 10, color: '#999' }}>+{dayTasks.length - 4} 更多</Text>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ==================== 周视图 ====================
function WeekView({ tasks, goals, weekStart, onToggle, onTaskClick }: {
  tasks: Task[]; goals: Goal[]; weekStart: dayjs.Dayjs;
  onToggle: (t: Task) => void; onTaskClick: (t: Task) => void;
}) {
  const goalMap = new Map(goals.map(g => [g.id, g]));
  const days = Array.from({ length: 7 }, (_, i) => weekStart.add(i, 'day'));
  const today = dayjs().format('YYYY-MM-DD');

  return (
    <div>
      {/* 日期头 */}
      <div style={{ display: 'flex', borderBottom: '1px solid #f0f0f0', marginBottom: 4 }}>
        <div style={{ width: 40, flexShrink: 0 }} />
        {days.map(day => {
          const dateStr = day.format('YYYY-MM-DD');
          const isToday = dateStr === today;
          return (
            <div key={dateStr} style={{ flex: 1, textAlign: 'center', padding: '4px 0' }}>
              <Text style={{ fontSize: 11, color: '#999' }}>{day.format('dd')}</Text>
              <div style={{
                width: 24, height: 24, borderRadius: '50%', margin: '1px auto',
                background: isToday ? '#1677ff' : 'transparent',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                <Text style={{ fontSize: 12, fontWeight: 600, color: isToday ? '#fff' : '#333' }}>
                  {day.format('D')}
                </Text>
              </div>
            </div>
          );
        })}
      </div>

      {/* 时间轴 + 任务 */}
      <div style={{ position: 'relative', minHeight: 16 * HOUR_HEIGHT }}>
        {HOURS.filter(h => h >= 6 && h <= 23).map(h => (
          <div key={h} style={{
            display: 'flex', borderTop: '1px solid #f5f5f5', height: HOUR_HEIGHT,
          }}>
            <Text style={{
              width: 40, fontSize: 10, color: '#bbb', textAlign: 'right',
              paddingRight: 4, lineHeight: `${HOUR_HEIGHT}px`, flexShrink: 0,
            }}>{String(h).padStart(2, '0')}</Text>
            {days.map(day => (
              <div key={day.format('YYYY-MM-DD')} style={{
                flex: 1, borderLeft: '1px solid #f0f0f0', position: 'relative',
              }}>
                {/* 任务渲染由下层完成 */}
              </div>
            ))}
          </div>
        ))}

        {/* 任务卡片 */}
        {days.flatMap(day => {
          const dateStr = day.format('YYYY-MM-DD');
          return tasks.filter(t => t.date === dateStr && t.start_time).map(task => {
            const [sh, sm] = task.start_time!.split(':').map(Number);
            const [eh, em] = (task.end_time || task.start_time!).split(':').map(Number);
            const top = ((sh - 6) * 60 + sm) / 60 * HOUR_HEIGHT;
            const height = Math.max(((eh * 60 + em) - (sh * 60 + sm)) / 60 * HOUR_HEIGHT, 18);
            const goal = goalMap.get(task.goal_id);
            const colIdx = days.findIndex(d => d.format('YYYY-MM-DD') === dateStr);
            const isDone = task.status === 'done';

            return (
              <div key={task.id} onClick={() => !isDone && onTaskClick(task)}
                style={{
                  position: 'absolute',
                  left: `calc(44px + ${colIdx} * (100% - 44px) / 7)`,
                  width: `calc((100% - 44px) / 7 - 4px)`,
                  top, height, minHeight: 18,
                  background: isDone ? '#f6ffed' : (goal?.color || '#1677ff') + '20',
                  borderLeft: `2px solid ${goal?.color || '#1677ff'}`,
                  borderRadius: 3, padding: '1px 4px', cursor: 'pointer',
                  opacity: isDone ? 0.5 : 1, overflow: 'hidden', fontSize: 11,
                  boxSizing: 'border-box',
                }}>
                <Text style={{
                  fontSize: 11, color: isDone ? '#bbb' : '#333',
                  textDecoration: isDone ? 'line-through' : 'none',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  display: 'block',
                }}>{task.title}</Text>
              </div>
            );
          });
        })}
      </div>
    </div>
  );
}

// ==================== 月视图 ====================
function MonthView({ tasks, goals, monthStart, onToggle, onTaskClick, onDateSelect }: {
  tasks: Task[]; goals: Goal[]; monthStart: dayjs.Dayjs;
  onToggle: (t: Task) => void; onTaskClick: (t: Task) => void;
  onDateSelect?: (date: string) => void;
}) {
  const goalMap = new Map(goals.map(g => [g.id, g]));
  const start = monthStart.startOf('month').weekday(0);
  const daysInMonth = monthStart.daysInMonth();
  const today = dayjs().format('YYYY-MM-DD');

  const weeks: (dayjs.Dayjs | null)[][] = [];
  let week: (dayjs.Dayjs | null)[] = [];
  for (let i = 0; i < start.date(); i++) week.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    week.push(monthStart.date(d));
    if (week.length === 7) { weeks.push(week); week = []; }
  }
  if (week.length > 0) { while (week.length < 7) week.push(null); weeks.push(week); }

  const weekLabels = ['日', '一', '二', '三', '四', '五', '六'];

  return (
    <div>
      {/* 星期头 */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', textAlign: 'center', marginBottom: 4 }}>
        {weekLabels.map((w, i) => (
          <Text key={i} style={{ fontSize: 11, color: i >= 6 ? '#ff4d4f' : '#999' }}>{w}</Text>
        ))}
      </div>

      {/* 日期网格 */}
      {weeks.map((row, ri) => (
        <div key={ri} style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', minHeight: 60, borderBottom: '1px solid #f5f5f5' }}>
          {row.map((day, ci) => {
            if (!day) return <div key={`e${ci}`} />;
            const dateStr = day.format('YYYY-MM-DD');
            const isToday = dateStr === today;
            const dayTasks = tasks.filter(t => t.date === dateStr).slice(0, 3);

            return (
              <div key={dateStr} onClick={() => onDateSelect?.(dateStr)}
                style={{
                  padding: 2, cursor: 'pointer', minHeight: 50,
                  background: isToday ? '#e6f4ff' : 'transparent',
                  borderLeft: ci > 0 ? '1px solid #f0f0f0' : 'none',
                }}>
                <div style={{
                  width: 20, height: 20, borderRadius: '50%', margin: '0 auto 1px',
                  background: isToday ? '#1677ff' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Text style={{ fontSize: 11, fontWeight: isToday ? 700 : 400, color: isToday ? '#fff' : '#333' }}>
                    {day.format('D')}
                  </Text>
                </div>
                {dayTasks.map(task => (
                  <div key={task.id} onClick={(e) => { e.stopPropagation(); onTaskClick(task); }}
                    style={{
                      fontSize: 9, padding: '1px 2px', marginBottom: 1, borderRadius: 2,
                      background: (goalMap.get(task.goal_id)?.color || '#1677ff') + '20',
                      borderLeft: `2px solid ${goalMap.get(task.goal_id)?.color || '#1677ff'}`,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      opacity: task.status === 'done' ? 0.5 : 1, cursor: 'pointer',
                    }}>
                    {task.title.slice(0, 6)}
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ==================== 主页面 ====================
export default function CalendarPage() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<string>('day');
  const [currentDate, setCurrentDate] = useState(dayjs());
  const [dayCount, setDayCount] = useState<number>(2);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const goalMap = new Map(goals.map(g => [g.id, g]));

  // ==================== 获取数据范围 ====================
  const getDateRange = useCallback(() => {
    if (view === 'day') {
      const to = currentDate.add(dayCount - 1, 'day');
      return { from: currentDate.format('YYYY-MM-DD'), to: to.format('YYYY-MM-DD') };
    }
    if (view === 'week') {
      const ws = currentDate.weekday(0);
      const we = currentDate.weekday(6);
      return { from: ws.format('YYYY-MM-DD'), to: we.format('YYYY-MM-DD') };
    }
    if (view === 'month') {
      return {
        from: currentDate.startOf('month').format('YYYY-MM-DD'),
        to: currentDate.endOf('month').format('YYYY-MM-DD'),
      };
    }
    return { from: currentDate.format('YYYY-MM-DD'), to: currentDate.format('YYYY-MM-DD') };
  }, [view, currentDate, dayCount]);

  // ==================== 导航 ====================
  const navigate = useCallback((dir: 1 | -1) => {
    if (view === 'day') setCurrentDate(prev => prev.add(dir * dayCount, 'day'));
    else if (view === 'week') setCurrentDate(prev => prev.add(dir * 7, 'day'));
    else if (view === 'month') setCurrentDate(prev => prev.add(dir, 'month'));
    else setCurrentDate(prev => prev.add(dir * dayCount, 'day'));
  }, [view, dayCount]);

  const goToday = useCallback(() => setCurrentDate(dayjs()), []);

  // ==================== 加载 ====================
  const fetchData = useCallback(async () => {
    setLoading(true);
    const { from, to } = getDateRange();
    try {
      const [{ data: t }, { data: g }] = await Promise.all([
        api.get('/tasks', { params: { date_from: from, date_to: to } }),
        api.get('/goals'),
      ]);
      setTasks(Array.isArray(t) ? t : []);
      setGoals(Array.isArray(g) ? g : []);
    } catch { /* ignore */ }
    setLoading(false);
  }, [getDateRange]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // ==================== 操作 ====================
  const handleToggle = useCallback(async (task: Task) => {
    const nd = task.status === 'done' ? 'pending' : 'done';
    try {
      if (nd === 'done') await api.post(`/tasks/${task.id}/done`);
      else await api.patch(`/tasks/${task.id}`, { status: 'pending' });
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, status: nd } : t));
    } catch { message.error('操作失败'); }
  }, []);

  // ==================== 视图标题 ====================
  const viewTitle = () => {
    if (view === 'day') {
      if (dayCount === 1) return currentDate.format('YYYY年M月D日 dddd');
      return `${currentDate.format('M月D日')} - ${currentDate.add(dayCount - 1, 'day').format('M月D日')}`;
    }
    if (view === 'week') {
      const ws = currentDate.weekday(0);
      const we = currentDate.weekday(6);
      return `${ws.format('M/D')} - ${we.format('M/D')}`;
    }
    return currentDate.format('YYYY年M月');
  };

  // ==================== 渲染 ====================
  const handleViewChange = useCallback((v: string) => {
    if (v.startsWith('day:')) {
      setView('day');
      setDayCount(parseInt(v.split(':')[1]) as 1|2|3);
    } else {
      setView(v);
      if (v === 'day') setDayCount(1);
    }
  }, []);

  return (
    <div style={{ background: '#fff', minHeight: '100vh' }}>
      {/* 顶部导航 */}
      <div style={{
        padding: '12px 12px 0', position: 'sticky', top: 0,
        background: '#fff', zIndex: 50, borderBottom: '1px solid #f0f0f0',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <LeftOutlined onClick={() => navigate(-1)} style={{ fontSize: 16, cursor: 'pointer', color: '#666' }} />
            <Text strong style={{ fontSize: 15 }}>{viewTitle()}</Text>
            <RightOutlined onClick={() => navigate(1)} style={{ fontSize: 16, cursor: 'pointer', color: '#666' }} />
          </div>
          <Text onClick={goToday} style={{ fontSize: 12, color: '#1677ff', cursor: 'pointer' }}>今天</Text>
        </div>

        {/* 视图切换 */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <Segmented
            value={view === 'day' ? `day:${dayCount}` : view}
            onChange={handleViewChange}
            options={[
              { value: 'day:1', label: '日' },
              { value: 'day:2', label: '2日' },
              { value: 'day:3', label: '3日' },
              { value: 'week', label: '周' },
              { value: 'month', label: '月' },
            ]}
            size="small"
          />
        </div>
      </div>

      {/* 内容 */}
      <div style={{ padding: '0 12px 12px' }}>
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 48 }}><Spin /></div>
        ) : view === 'day' ? (
          <DayView tasks={tasks} goals={goals} onToggle={handleToggle} onTaskClick={(t) => { setSelectedTask(t); setSheetVisible(true); }} />
        ) : view === 'week' ? (
          <WeekView tasks={tasks} goals={goals} weekStart={currentDate.weekday(0)} onToggle={handleToggle} onTaskClick={(t) => { setSelectedTask(t); setSheetVisible(true); }} />
        ) : view === 'month' ? (
          <MonthView tasks={tasks} goals={goals} monthStart={currentDate.startOf('month')} onToggle={handleToggle} onTaskClick={(t) => { setSelectedTask(t); setSheetVisible(true); }} onDateSelect={(d) => { setCurrentDate(dayjs(d)); setView('day'); }} />
        ) : null}
      </div>

      {/* 底部弹窗 */}
      <TaskBottomSheet
        visible={sheetVisible} task={selectedTask} goals={goals}
        onClose={() => { setSheetVisible(false); setSelectedTask(null); }}
        onUpdate={fetchData}
      />
    </div>
  );
}
