import { useState, useEffect, useCallback } from 'react';
import { Typography, Input, TimePicker, DatePicker, Button, Tag, message, Divider } from 'antd';
import { ClockCircleOutlined, CloseOutlined, DeleteOutlined, SaveOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../../api/client';

const { Text, Title } = Typography;
const { TextArea } = Input;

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
  goal_title?: string; goal_color?: string;
}

interface Goal {
  id: string; title: string; color?: string;
}

// ==================== 底部滑出组件 ====================
export default function TaskBottomSheet({
  visible, task, goals, onClose, onUpdate,
}: {
  visible: boolean;
  task: Task | null;
  goals: Goal[];
  onClose: () => void;
  onUpdate: () => void;
}) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskDate, setTaskDate] = useState<dayjs.Dayjs | null>(null);
  const [startTime, setStartTime] = useState<dayjs.Dayjs | null>(null);
  const [endTime, setEndTime] = useState<dayjs.Dayjs | null>(null);
  const [saving, setSaving] = useState(false);

  // 同步任务数据到表单
  useEffect(() => {
    if (task) {
      setTitle(task.title);
      setDescription(task.description || '');
      setTaskDate(task.date ? dayjs(task.date) : null);
      setStartTime(task.start_time ? dayjs(task.start_time, 'HH:mm') : null);
      setEndTime(task.end_time ? dayjs(task.end_time, 'HH:mm') : null);
    }
  }, [task]);

  const handleSave = useCallback(async () => {
    if (!task) return;
    if (!title.trim()) { message.warning('请输入任务名称'); return; }
    setSaving(true);
    try {
      await api.patch(`/tasks/${task.id}`, {
        title: title.trim(),
        description: description.trim() || undefined,
        date: taskDate?.format('YYYY-MM-DD'),
        start_time: startTime?.format('HH:mm'),
        end_time: endTime?.format('HH:mm'),
      });
      message.success('保存成功');
      onUpdate();
      onClose();
    } catch {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  }, [task, title, description, taskDate, startTime, endTime, onUpdate, onClose]);

  const handleDelete = useCallback(async () => {
    if (!task) return;
    try {
      await api.delete(`/tasks/${task.id}`);
      message.success('已删除');
      onUpdate();
      onClose();
    } catch {
      message.error('删除失败');
    }
  }, [task, onUpdate, onClose]);

  const handleToggleComplete = useCallback(async () => {
    if (!task) return;
    const newStatus = task.status === 'done' ? 'pending' : 'done';
    try {
      if (newStatus === 'done') {
        await api.post(`/tasks/${task.id}/done`);
      } else {
        await api.patch(`/tasks/${task.id}`, { status: 'pending' });
      }
      message.success(newStatus === 'done' ? '✅ 任务完成！' : '已恢复');
      onUpdate();
      onClose();
    } catch {
      message.error('操作失败');
    }
  }, [task, onUpdate, onClose]);

  if (!visible || !task) return null;

  const isDone = task.status === 'done';
  const goal = goals.find(g => g.id === task.goal_id);
  const goalColor = goal?.color || '#1677ff';

  return (
    <>
      {/* 遮罩层 */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
          background: 'rgba(0,0,0,0.4)', zIndex: 999,
          animation: 'fadeIn 0.2s ease',
        }}
      />

      {/* 底部面板 */}
      <div style={{
        position: 'fixed', bottom: 0, left: 0, right: 0,
        background: '#fff', borderRadius: '16px 16px 0 0',
        zIndex: 1000, maxHeight: '85vh', overflow: 'auto',
        padding: '20px 20px 40px',
        boxShadow: '0 -4px 20px rgba(0,0,0,0.12)',
        animation: 'slideUp 0.25s ease',
      }}>
        {/* 拖拽手柄 */}
        <div style={{
          width: 36, height: 4, borderRadius: 2,
          background: '#e0e0e0', margin: '-8px auto 12px',
        }} />

        {/* 标题行 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div
            onClick={handleToggleComplete}
            style={{
              width: 26, height: 26, borderRadius: '50%',
              border: `2.5px solid ${isDone ? '#52c41a' : '#d9d9d9'}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isDone ? '#52c41a' : 'transparent',
              fontSize: 14, color: '#fff', cursor: 'pointer', flexShrink: 0,
            }}
          >
            {isDone ? '✓' : ''}
          </div>
          <Text style={{
            fontSize: 18, fontWeight: 600, flex: 1,
            color: isDone ? '#bbb' : '#333',
            textDecoration: isDone ? 'line-through' : 'none',
          }}>
            {task.title}
          </Text>
          <CloseOutlined onClick={onClose} style={{ fontSize: 18, color: '#999', cursor: 'pointer' }} />
        </div>

        {/* 目标标签 */}
        {goal && (
          <Tag color={goal.color || 'blue'} style={{ marginBottom: 16, fontSize: 12 }}>
            🎯 {goal.title}
          </Tag>
        )}

        {/* 奖励展示 */}
        {isDone && task.reward_details && (
          <div style={{
            background: '#fffbe6', borderRadius: 8, padding: '8px 12px',
            marginBottom: 16, border: '1px solid #ffe58f',
          }}>
            <Text style={{ fontSize: 13, color: '#d48806' }}>
              ⭐ 获得 {task.reward_details.total_points} 奖励点
            </Text>
          </div>
        )}

        <Divider style={{ margin: '8px 0 16px' }} />

        {/* 编辑表单 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>任务名称</Text>
            <Input
              value={title}
              onChange={e => setTitle(e.target.value)}
              size="large"
              placeholder="任务名称"
            />
          </div>

          <div>
            <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>描述</Text>
            <TextArea
              value={description}
              onChange={e => setDescription(e.target.value)}
              rows={2}
              placeholder="添加描述..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>日期</Text>
              <DatePicker
                value={taskDate}
                onChange={d => setTaskDate(d)}
                style={{ width: '100%' }}
                size="large"
              />
            </div>
            <div>
              <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>时长</Text>
              <Text style={{ fontSize: 15, color: '#333', lineHeight: '40px' }}>
                {task.duration_min} 分钟
              </Text>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>开始时间</Text>
              <TimePicker
                value={startTime}
                onChange={t => setStartTime(t)}
                format="HH:mm"
                style={{ width: '100%' }}
                size="large"
                minuteStep={5}
              />
            </div>
            <div>
              <Text style={{ fontSize: 12, color: '#999', marginBottom: 4, display: 'block' }}>结束时间</Text>
              <TimePicker
                value={endTime}
                onChange={t => setEndTime(t)}
                format="HH:mm"
                style={{ width: '100%' }}
                size="large"
                minuteStep={5}
              />
            </div>
          </div>
        </div>

        {/* 操作按钮 */}
        <div style={{ display: 'flex', gap: 12, marginTop: 24 }}>
          <Button
            danger
            icon={<DeleteOutlined />}
            onClick={handleDelete}
            style={{ flex: 1 }}
          >
            删除
          </Button>
          <Button
            onClick={onClose}
            style={{ flex: 1 }}
          >
            取消
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            onClick={handleSave}
            loading={saving}
            style={{ flex: 1 }}
          >
            保存
          </Button>
        </div>
      </div>

      {/* 动画关键帧 */}
      <style>{`
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes slideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
      `}</style>
    </>
  );
}
