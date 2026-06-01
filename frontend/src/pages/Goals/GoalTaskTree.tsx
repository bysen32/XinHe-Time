import { useState, useEffect, useCallback } from 'react';
import {
  Modal, Tree, Spin, Empty, Tag, Typography, Progress, Button,
  message, Tooltip, Space, Input, Checkbox, DatePicker, TimePicker, Form,
} from 'antd';
import {
  CheckCircleOutlined, ClockCircleOutlined,
  FolderOutlined, FolderOpenOutlined,
  AimOutlined, RightOutlined, DownOutlined,
} from '@ant-design/icons';
import { DataNode } from 'antd/es/tree';
import api from '../../api/client';
import dayjs from 'dayjs';

interface Goal {
  id: string;
  title: string;
  color?: string;
  category?: string;
  progress?: string;
}

interface GoalTaskTreeProps {
  goal: Goal;
  open: boolean;
  onClose: () => void;
  onTaskToggled?: () => void;
}

// 定义树节点数据结构
interface TreeNodeData {
  key: string;
  title: string;
  type: 'goal' | 'group' | 'task';
  children?: TreeNodeData[];
  task_id?: string;
  status?: string;
  date?: string;
  start_time?: string;
  end_time?: string;
  duration_min?: number;
  color?: string;
  category?: string;
  progress?: string;
  count?: number;
  done_count?: number;
}

export default function GoalTaskTree({ goal, open, onClose, onTaskToggled }: GoalTaskTreeProps) {
  const [treeData, setTreeData] = useState<TreeNodeData | null>(null);
  const [loading, setLoading] = useState(false);
  const [togglingIds, setTogglingIds] = useState<Set<string>>(new Set());
  const [expandedKeys, setExpandedKeys] = useState<React.Key[]>([]);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [editTask, setEditTask] = useState<TreeNodeData | null>(null);

  const fetchTree = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/goals/${goal.id}/tasks/tree`);
      setTreeData(data);
      // 默认展开前两层（goal + 所有date group）
      const keys: React.Key[] = [data.key];
      if (data.children) {
        data.children.forEach((c: TreeNodeData) => keys.push(c.key));
      }
      setExpandedKeys(keys);
    } catch {
      message.error('加载任务树失败');
    } finally {
      setLoading(false);
    }
  }, [goal.id]);

  useEffect(() => {
    if (open) fetchTree();
  }, [open, fetchTree]);

  // 拖拽任务到其他日期组
  const handleTreeDrop = useCallback(async (info: any) => {
    const { dragNode, node } = info;
    const dragKey = dragNode?.key || '';
    const dropKey = node?.key || '';

    // 只允许 task 拖到 group
    const isDragTask = typeof dragKey === 'string' && dragKey.startsWith('task_');
    const isDropGroup = typeof dropKey === 'string' && dropKey.startsWith('date_');
    if (!isDragTask || !isDropGroup) {
      message.info('只能将任务拖拽到其他日期分组');
      return;
    }

    const taskId = (dragKey as string).replace('task_', '');
    // 解析目标日期：key = "date_{goalId}_{YYYY-MM-DD}"
    const parts = (dropKey as string).split('_');
    const targetDate = parts.slice(2).join('_'); // YYYY-MM-DD

    // 查找当前任务信息以确认日期是否不同
    const currentTask = treeData ? findTaskInTree(treeData, taskId) : null;
    if (currentTask && currentTask.date === targetDate) {
      return; // 同一个日期，不需要操作
    }

    setDragOverKey(null);
    try {
      await api.patch(`/tasks/${taskId}`, { date: targetDate });
      message.success(`✅ 任务已移至 ${targetDate}`);
      await fetchTree();
      onTaskToggled?.();
    } catch {
      message.error('移动任务失败');
    }
  }, [treeData, fetchTree, onTaskToggled]);

  // 在树中按 taskId 查找任务
  const findTaskInTree = (node: TreeNodeData, taskId: string): TreeNodeData | null => {
    if (node.task_id === taskId) return node;
    if (node.children) {
      for (const child of node.children) {
        const found = findTaskInTree(child, taskId);
        if (found) return found;
      }
    }
    return null;
  };

  // 切换任务完成状态
  const toggleTask = async (taskId: string) => {
    if (togglingIds.has(taskId)) return;
    setTogglingIds(prev => new Set(prev).add(taskId));
    try {
      await api.post(`/tasks/${taskId}/done`);
      message.success('✅ 任务已完成！');
      // 刷新树
      await fetchTree();
      onTaskToggled?.();
    } catch {
      message.error('操作失败');
    } finally {
      setTogglingIds(prev => {
        const next = new Set(prev);
        next.delete(taskId);
        return next;
      });
    }
  };

  // 将后端树数据转为 Ant Design Tree DataNode
  const toDataNode = (node: TreeNodeData): DataNode => {
    const isDone = node.type === 'task' && node.status === 'done';
    const isGoal = node.type === 'goal';
    const isGroup = node.type === 'group';

    // 计算组内进度
    const progressPercent = node.count && node.count > 0
      ? Math.round(((node.done_count || 0) / node.count) * 100)
      : 0;

    const title = (
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 0',
          cursor: isGoal || isGroup ? 'default' : 'pointer',
          opacity: isDone ? 0.6 : 1,
          textDecoration: isDone ? 'line-through' : 'none',
          fontSize: isGoal ? 16 : isGroup ? 14 : 13,
          fontWeight: isGoal ? 700 : isGroup ? 600 : 400,
          userSelect: 'none',
          background: (isGroup && dragOverKey === node.key) ? '#e6f7ff' : 'transparent',
          borderRadius: 4,
          paddingLeft: 4,
          paddingRight: 4,
        }}
        onClick={(e) => {
          if (node.type === 'task' && node.task_id) {
            e.stopPropagation();
            setEditTask(node);
          }
        }}
      >
        {/* 任务完成复选框 */}
        {node.type === 'task' && (
          <Checkbox
            checked={isDone}
            onChange={async (e) => {
              e.stopPropagation();
              if (node.task_id) {
                await toggleTask(node.task_id);
              }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{ marginRight: 2 }}
          />
        )}
        {/* 图标 */}
        {isGoal && (
          <AimOutlined style={{ color: node.color || '#1890ff', fontSize: 18 }} />
        )}
        {isGroup && (
          <FolderOutlined style={{ color: '#faad14', fontSize: 14 }} />
        )}
        {isGoal && (
          <Tag color={node.color || '#1890ff'} style={{ marginLeft: 4 }}>
            {node.category}
          </Tag>
        )}
        {isGroup && node.count && node.count > 0 && (
          <Tag style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px' }}>
            {node.done_count}/{node.count}
          </Tag>
        )}
        {/* 任务名 */}
        <span style={{
          maxWidth: isGoal ? 400 : isGroup ? 300 : 250,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
        }}>
          {node.title}
        </span>
        {/* 已完成标记 */}
        {isDone && (
          <CheckCircleOutlined style={{ color: '#52c41a', fontSize: 14 }} />
        )}
        {/* 任务时间 */}
        {node.type === 'task' && node.start_time && (
          <Tag style={{ fontSize: 11, marginLeft: 4, opacity: 0.7 }}>
            {node.start_time}{node.end_time ? `-${node.end_time}` : ''}
            {node.duration_min ? ` (${node.duration_min}分钟)` : ''}
          </Tag>
        )}
        {/* 进度条 */}
        {isGoal && node.count && node.count > 0 && (
          <Progress
            percent={progressPercent}
            size="small"
            style={{ width: 120, marginLeft: 12 }}
            strokeColor={node.color || '#1890ff'}
            format={() => `${node.done_count || 0}/${node.count}`}
          />
        )}
        {isGroup && node.count && node.count > 0 && (
          <Progress
            percent={progressPercent}
            size="small"
            style={{ width: 80, marginLeft: 8 }}
            format={() => ''}
            strokeColor="#52c41a"
          />
        )}
      </span>
    );

    const nodeData: DataNode = {
      key: node.key,
      title,
      icon: isGoal
        ? <AimOutlined style={{ color: node.color || '#1890bf', fontSize: 16 }} />
        : isGroup
          ? <FolderOutlined style={{ color: '#faad14' }} />
          : isDone
            ? <CheckCircleOutlined style={{ color: '#52c41a' }} />
            : <ClockCircleOutlined style={{ color: '#1890ff' }} />,
      switcherIcon: ({ expanded }) => {
        if (isGoal) return null;
        if (isGroup && node.children?.length) {
          return expanded ? <DownOutlined style={{ fontSize: 12 }} /> : <RightOutlined style={{ fontSize: 12 }} />;
        }
        if (isGroup && (!node.children || node.children.length === 0)) return null;
        return null;
      },
      children: node.children?.map(toDataNode),
    };

    return nodeData;
  };

  const dataNodes: DataNode[] = treeData ? [toDataNode(treeData)] : [];

  // 自定义节点样式容器
  const containerStyle: React.CSSProperties = {
    minHeight: 300,
    maxHeight: '65vh',
    overflow: 'auto',
    padding: '8px 0',
    background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)',
    borderRadius: 12,
  };

  return (
    <Modal
      title={
        <Space>
          <AimOutlined style={{ color: goal.color || '#1890ff' }} />
          <span>🗺️ 任务思维导图 — {goal.title}</span>
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" onClick={onClose}>
          关闭
        </Button>,
      ]}
      width={800}
      style={{ top: 20 }}
      styles={{ body: { padding: '12px 24px' } }}
    >
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0' }}>
          <Spin size="large" />
          <div style={{ marginTop: 12, color: '#999' }}>加载任务树...</div>
        </div>
      ) : !treeData || treeData.count === 0 ? (
        <Empty
          description="该目标还没有任务"
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      ) : (
        <div style={containerStyle}>
          <div style={{
            textAlign: 'center',
            padding: '12px 0 4px',
            fontSize: 12,
            color: '#888',
            borderBottom: '1px dashed #ddd',
            marginBottom: 8,
          }}>
            💡 ☑勾选完成 | 点击任务名编辑详情 | 拖拽移动日期
          </div>
          <div style={{
            display: 'flex',
            justifyContent: 'space-around',
            padding: '4px 0 8px',
            fontSize: 12,
            color: '#666',
            borderBottom: '1px dashed #eee',
            marginBottom: 4,
          }}>
            <span>📍 总计 <strong>{treeData.count}</strong> 个任务</span>
            <span>✅ 已完成 <strong style={{ color: '#52c41a' }}>{treeData.done_count}</strong> 个</span>
            <span>📊 完成率 <strong style={{ color: '#1890ff' }}>
              {treeData.count ? Math.round(((treeData.done_count || 0) / treeData.count) * 100) : 0}%
            </strong></span>
          </div>
          <Tree
            treeData={dataNodes}
            defaultExpandAll
            expandedKeys={expandedKeys as any}
            onExpand={(keys) => setExpandedKeys(keys)}
            showLine={{ showLeafIcon: false }}
            blockNode
            draggable
            onDrop={handleTreeDrop}
            onDragEnter={(info: any) => {
              const key = info.node?.key || '';
              if (typeof key === 'string' && key.startsWith('date_')) {
                setDragOverKey(key);
              }
            }}
            onDragLeave={() => setDragOverKey(null)}
            style={{
              background: 'transparent',
              padding: '8px 0',
            }}
            className={undefined}
          />
        </div>
      )}

      {/* 任务编辑弹窗 */}
      <Modal
        title="✏️ 编辑任务"
        open={!!editTask}
        onCancel={() => setEditTask(null)}
        footer={null}
        width={480}
        destroyOnClose
      >
        {editTask && <TaskEditForm node={editTask} onSaved={() => { setEditTask(null); fetchTree(); onTaskToggled?.(); }} />}
      </Modal>
    </Modal>
  );
}

// 任务编辑表单子组件
function TaskEditForm({ node, onSaved }: { node: TreeNodeData; onSaved: () => void }) {
  const [title, setTitle] = useState(node.title);
  const [date, setDate] = useState(node.date || '');
  const [startTime, setStartTime] = useState(node.start_time || '');
  const [durationMin, setDurationMin] = useState(node.duration_min || 30);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!title.trim()) { message.warning('任务名不能为空'); return; }
    setSaving(true);
    try {
      const payload: any = { title: title.trim() };
      if (date && date !== node.date) payload.date = date;
      if (startTime && startTime !== node.start_time) payload.start_time = startTime;
      if (durationMin !== node.duration_min) payload.duration_min = durationMin;
      if (node.task_id) {
        await api.patch(`/tasks/${node.task_id}`, payload);
        message.success('✅ 任务已更新');
        onSaved();
      }
    } catch { message.error('保存失败'); }
    finally { setSaving(false); }
  };

  return (
    <Form layout="vertical" style={{ marginTop: 8 }}>
      <Form.Item label="任务名称">
        <Input value={title} onChange={e => setTitle(e.target.value)} />
      </Form.Item>
      <Form.Item label="日期">
        <DatePicker
          value={date ? dayjs(date) : null}
          onChange={(d) => setDate(d ? d.format('YYYY-MM-DD') : '')}
          style={{ width: '100%' }}
        />
      </Form.Item>
      <Space style={{ width: '100%' }} size={12}>
        <Form.Item label="开始时间">
          <TimePicker
            value={startTime ? dayjs(startTime, 'HH:mm') : null}
            onChange={(t) => setStartTime(t ? t.format('HH:mm') : '')}
            format="HH:mm"
            minuteStep={5}
          />
        </Form.Item>
        <Form.Item label="时长(分钟)">
          <Input
            type="number"
            value={durationMin}
            onChange={e => setDurationMin(Number(e.target.value) || 30)}
            style={{ width: 100 }}
            min={5}
            max={480}
          />
        </Form.Item>
      </Space>
      <div style={{ textAlign: 'right', marginTop: 12 }}>
        <Button onClick={() => onSaved()} style={{ marginRight: 8 }}>取消</Button>
        <Button type="primary" onClick={handleSave} loading={saving}>
          保存修改
        </Button>
      </div>
    </Form>
  );
}
