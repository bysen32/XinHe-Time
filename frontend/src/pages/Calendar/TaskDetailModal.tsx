import { useState } from 'react';
import {
  Modal, Typography, Tag, Descriptions, Row, Col, Card, message,
  Input, TimePicker, Button, Select, Popconfirm,
} from 'antd';
import {
  ClockCircleOutlined, CheckCircleOutlined, FieldTimeOutlined,
  EditOutlined, CloseOutlined, DeleteOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import api from '../../api/client';

const { Text, Title, Paragraph } = Typography;

// ==================== 类型 ====================

interface RewardDetails {
  strength: number;
  charm: number;
  vitality: number;
  knowledge: number;
  endurance: number;
  wisdom: number;
  total_points: number;
}

interface Task {
  id: string;
  title: string;
  description?: string | null;
  date: string;
  start_time?: string;
  end_time?: string;
  status: string;
  goal_id: string;
  duration_min: number;
  sort_order: number;
  reward_details?: RewardDetails | null;
}

interface Goal {
  id: string;
  title: string;
  category: string;
  color?: string;
}

const ATTR_ICONS: Record<string, { icon: string; label: string }> = {
  strength: { icon: '💪', label: '力量' },
  charm: { icon: '🫦', label: '魅力' },
  vitality: { icon: '❤️', label: '活力' },
  knowledge: { icon: '🧠', label: '知识' },
  endurance: { icon: '🏃', label: '耐力' },
  wisdom: { icon: '✨', label: '智慧' },
};

const STATUS_MAP: Record<string, { color: string; label: string }> = {
  pending: { color: 'processing', label: '待办' },
  in_progress: { color: 'warning', label: '进行中' },
  done: { color: 'success', label: '已完成' },
  skipped: { color: 'default', label: '已跳过' },
};

const CATEGORY_LABELS: Record<string, string> = {
  fitness: '🏋️ 健身', study: '📚 学习', work: '💼 工作',
  creation: '🎨 创作', reading: '📖 阅读', life: '🌿 生活',
  health: '🏥 健康', finance: '💰 理财', other: '📌 其他',
};

// ==================== 属性奖励展示 ====================

function RewardBreakdown({ reward }: { reward: RewardDetails }) {
  const items = Object.entries(ATTR_ICONS)
    .filter(([key]) => (reward as any)[key] > 0)
    .map(([key, { icon, label }]) => ({ key, icon, label, val: (reward as any)[key] }));

  if (items.length === 0) return <Text type="secondary">无属性奖励</Text>;

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
      {items.map(({ icon, label, val }) => (
        <Tag key={label} style={{ fontSize: 14, padding: '4px 10px' }}>
          {icon} {label} <Text strong>+{val}</Text>
        </Tag>
      ))}
      <Tag color="gold" style={{ fontSize: 14, padding: '4px 10px' }}>
        ⭐ 总计 <Text strong>+{reward.total_points}</Text>
      </Tag>
    </div>
  );
}

// ==================== 主弹窗组件 ====================

interface Props {
  task: Task | null;
  goal?: Goal | null;
  visible: boolean;
  onClose: () => void;
  onUpdate: (updatedData?: any) => void; // 刷新列表 + 可选更新数据
}

export default function TaskDetailModal({ task, goal, visible, onClose, onUpdate }: Props) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editStartTime, setEditStartTime] = useState<dayjs.Dayjs | null>(null);
  const [editEndTime, setEditEndTime] = useState<dayjs.Dayjs | null>(null);
  const [editDuration, setEditDuration] = useState(30);
  const [editStatus, setEditStatus] = useState('pending');

  // 初始化编辑字段
  const initEdit = () => {
    if (!task) return;
    setEditTitle(task.title);
    setEditDesc(task.description || '');
    setEditStartTime(task.start_time ? dayjs(task.date + ' ' + task.start_time) : null);
    setEditEndTime(task.end_time ? dayjs(task.date + ' ' + task.end_time) : null);
    setEditDuration(task.duration_min);
    setEditStatus(task.status);
  };

  // 打开编辑时初始化
  const startEdit = () => {
    initEdit();
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    initEdit();
  };

  const saveEdit = async () => {
    if (!task) return;
    setSaving(true);
    try {
      let saveStart = editStartTime;
      let saveEnd = editEndTime;
      let saveDuration = editDuration;

      // 三字段一致性校验：有起止时间则时长由它们决定
      if (saveStart && saveEnd) {
        const diff = saveEnd.diff(saveStart, 'minute');
        if (diff > 0) saveDuration = diff;
        else {
          // 结束时间早于开始时间 → 跨天处理
          saveEnd = saveStart.add(saveDuration, 'minute');
        }
      } else if (saveStart && !saveEnd) {
        // 有开始无结束 → 根据时长计算结束
        saveEnd = saveStart.add(saveDuration, 'minute');
      } else if (!saveStart && saveEnd) {
        // 无开始只有结束 → 根据时长计算开始
        saveStart = saveEnd.subtract(saveDuration, 'minute');
      }

      const payload: any = {
        title: editTitle,
        description: editDesc || null,
        duration_min: saveDuration,
        status: editStatus,
      };
      if (saveStart) payload.start_time = saveStart.format('HH:mm');
      else payload.start_time = null;
      if (saveEnd) payload.end_time = saveEnd.format('HH:mm');
      else payload.end_time = null;

      await api.patch(`/tasks/${task.id}`, payload);
      message.success('任务已更新');
      setEditing(false);
      // 把更新后的数据传回父组件刷新 selectedTask
      onUpdate(payload);
    } catch {
      message.error('更新失败');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task) return;
    setDeleting(true);
    try {
      await api.delete(`/tasks/${task.id}`);
      message.success('任务已删除');
      onClose();
      onUpdate();
    } catch {
      message.error('删除失败');
    } finally {
      setDeleting(false);
    }
  };

  if (!task) return null;

  const isDone = task.status === 'done';
  const timeRange = task.start_time
    ? task.end_time
      ? `${task.start_time.slice(0, 5)} - ${task.end_time.slice(0, 5)}`
      : task.start_time.slice(0, 5)
    : null;

  const statusInfo = STATUS_MAP[task.status] || { color: 'default', label: task.status };

  return (
    <Modal
      title={
        <span style={{ fontSize: 16 }}>
          {isDone ? '✅ ' : '📋 '}
          任务详情
        </span>
      }
      open={visible}
      onCancel={onClose}
      width={520}
      footer={null}
      destroyOnClose
    >
      {editing ? (
        /* ============ 编辑模式 ============ */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>标题</Text>
            <Input value={editTitle} onChange={e => setEditTitle(e.target.value)} />
          </div>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>描述</Text>
            <Input.TextArea value={editDesc} onChange={e => setEditDesc(e.target.value)} rows={3} />
          </div>
          <Row gutter={12}>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>开始时间</Text>
              <TimePicker
                value={editStartTime}
                onChange={(t) => {
                  setEditStartTime(t);
                  // 修改开始时间 → 保持时长，自动更新结束时间
                  if (t && editDuration > 0) {
                    const newEnd = t.add(editDuration, 'minute');
                    setEditEndTime(newEnd);
                  }
                }}
                format="HH:mm"
                style={{ width: '100%' }}
              />
            </Col>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>结束时间</Text>
              <TimePicker
                value={editEndTime}
                onChange={(t) => {
                  setEditEndTime(t);
                  // 修改结束时间 → 自动重新计算时长
                  if (t && editStartTime) {
                    const diff = t.diff(editStartTime, 'minute');
                    if (diff > 0) setEditDuration(diff);
                  }
                }}
                format="HH:mm"
                style={{ width: '100%' }}
              />
            </Col>
            <Col span={8}>
              <Text type="secondary" style={{ fontSize: 12 }}>时长(分)</Text>
              <Input
                type="number"
                value={editDuration}
                onChange={e => {
                  const d = Number(e.target.value) || 30;
                  setEditDuration(d);
                  // 修改时长 → 保持开始时间，自动更新结束时间
                  if (editStartTime && d > 0) {
                    setEditEndTime(editStartTime.add(d, 'minute'));
                  }
                }}
              />
            </Col>
          </Row>
          <div>
            <Text type="secondary" style={{ fontSize: 12 }}>状态</Text>
            <Select
              value={editStatus}
              onChange={setEditStatus}
              style={{ width: '100%' }}
              options={[
                { label: '待办', value: 'pending' },
                { label: '进行中', value: 'in_progress' },
                { label: '已完成', value: 'done' },
                { label: '已跳过', value: 'skipped' },
              ]}
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 8 }}>
            <Popconfirm
              title="确认删除此任务？"
              description="删除后无法恢复"
              onConfirm={handleDelete}
              okText="确认删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
            >
              <Button icon={<DeleteOutlined />} danger loading={deleting}>
                删除任务
              </Button>
            </Popconfirm>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button icon={<CloseOutlined />} onClick={cancelEdit}>取消</Button>
              <Button type="primary" loading={saving} onClick={saveEdit}>
                保存
              </Button>
            </div>
          </div>
        </div>
      ) : (
        /* ============ 查看模式 ============ */
        <div>
          {/* 标题 + 描述 */}
          <Title level={4} style={{ margin: '0 0 4px 0' }}>{task.title}</Title>
          {task.description && (
            <Paragraph type="secondary" style={{ margin: '0 0 12px 0', fontSize: 13 }}>
              {task.description}
            </Paragraph>
          )}

          {/* 所属目标 */}
          {goal && (
            <Card size="small" style={{ marginBottom: 12, background: '#fafafa' }}>
              <Row align="middle" gutter={8}>
                <Col>
                  <Text type="secondary">所属目标：</Text>
                </Col>
                <Col>
                  <Tag color={goal.color || undefined} style={{ margin: 0 }}>
                    {CATEGORY_LABELS[goal.category] || goal.category}
                  </Tag>
                </Col>
                <Col>
                  <Text strong>{goal.title}</Text>
                </Col>
              </Row>
            </Card>
          )}

          {/* 详细信息 */}
          <Descriptions size="small" column={2} bordered style={{ marginBottom: 12 }}>
            <Descriptions.Item label={<><ClockCircleOutlined /> 日期</>}>
              {task.date}
            </Descriptions.Item>
            <Descriptions.Item label={<><FieldTimeOutlined /> 时长</>}>
              {task.duration_min} 分钟
            </Descriptions.Item>
            <Descriptions.Item label="开始时间" span={1}>
              {task.start_time ? task.start_time.slice(0, 5) : <Text type="secondary">-</Text>}
            </Descriptions.Item>
            <Descriptions.Item label="结束时间" span={1}>
              {task.end_time ? task.end_time.slice(0, 5) : <Text type="secondary">-</Text>}
            </Descriptions.Item>
            <Descriptions.Item label="时间段" span={2}>
              {timeRange ? (
                <Tag icon={<ClockCircleOutlined />} color="blue">{timeRange}</Tag>
              ) : (
                <Text type="secondary">未设置</Text>
              )}
            </Descriptions.Item>
            <Descriptions.Item label="状态" span={2}>
              <Tag color={statusInfo.color}>{statusInfo.label}</Tag>
            </Descriptions.Item>
          </Descriptions>

          {/* 奖励属性点 */}
          {task.reward_details ? (
            <Card
              size="small"
              title={isDone ? "🎁 属性奖励" : "🎯 预估奖励"}
              style={{ background: isDone ? '#fffbe6' : '#f6ffed', borderColor: isDone ? '#ffe58f' : '#b7eb8f' }}
            >
              <RewardBreakdown reward={task.reward_details} />
            </Card>
          ) : isDone && (
            <Card size="small" title="🎁 属性奖励" style={{ background: '#fafafa' }}>
              <Text type="secondary">暂无奖励数据</Text>
            </Card>
          )}

          {/* 操作按钮 */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
            <Popconfirm
              title="确认删除此任务？"
              description="删除后无法恢复"
              onConfirm={handleDelete}
              okText="确认删除"
              cancelText="取消"
              okButtonProps={{ danger: true }}
            >
              <Button icon={<DeleteOutlined />} danger loading={deleting}>
                删除任务
              </Button>
            </Popconfirm>
            <Button icon={<EditOutlined />} onClick={startEdit}>
              编辑任务
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
