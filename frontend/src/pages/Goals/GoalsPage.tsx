import { useState, useEffect } from 'react';
import {
  Typography, Card, Row, Col, Button, Modal, Form, Input,
  Select, DatePicker, Tag, Progress, Empty, Spin, message, Space,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, ShareAltOutlined,
  ThunderboltOutlined, BulbOutlined,
} from '@ant-design/icons';
import api from '../../api/client';
import dayjs from 'dayjs';
import GoalTaskTree from './GoalTaskTree';
import AiTaskGenerator from './AiTaskGenerator';

interface Goal {
  id: string;
  title: string;
  description?: string;
  category: string;
  intensity: string;
  color: string;
  start_date: string;
  end_date: string;
  status: string;
  progress: string;
}

const categoryColors: Record<string, string> = {
  fitness: '#4CAF50',
  study: '#2196F3',
  work: '#FF9800',
  creation: '#9C27B0',
  reading: '#795548',
  life: '#00BCD4',
  health: '#F44336',
  finance: '#FFD700',
  other: '#607D8B',
};

export default function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [aiCreateOpen, setAiCreateOpen] = useState(false);
  const [aiCreating, setAiCreating] = useState(false);
  const [aiGoal, setAiGoal] = useState<Goal | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [treeGoal, setTreeGoal] = useState<Goal | null>(null);
  const [form] = Form.useForm();
  const [aiCreateForm] = Form.useForm();

  const fetchGoals = () => {
    setLoading(true);
    api.get('/goals').then(({ data }) => setGoals(data)).finally(() => setLoading(false));
  };

  useEffect(() => { fetchGoals(); }, []);

  const handleUpdate = async (values: any) => {
    if (!editingGoal) return;
    const payload = {
      ...values,
      start_date: values.date_range?.[0]?.format('YYYY-MM-DD'),
      end_date: values.date_range?.[1]?.format('YYYY-MM-DD'),
      color: editingGoal.color, // preserve existing color
    };
    delete payload.date_range;
    await api.patch(`/goals/${editingGoal.id}`, payload);
    message.success('目标更新成功！');
    setModalOpen(false);
    setEditingGoal(null);
    form.resetFields();
    fetchGoals();
  };

  const handleCreate = async (values: any) => {
    const payload = {
      ...values,
      start_date: values.date_range?.[0]?.format('YYYY-MM-DD'),
      end_date: values.date_range?.[1]?.format('YYYY-MM-DD'),
    };
    delete payload.date_range;
    await api.post('/goals', payload);
    message.success('目标创建成功！');
    setModalOpen(false);
    form.resetFields();
    fetchGoals();
  };

  const handleAiCreate = async (values: any) => {
    if (!values.text?.trim()) {
      message.warning('请输入你的目标描述');
      return;
    }
    setAiCreating(true);
    try {
      const { data } = await api.post('/ai/create-goal', {
        message: values.text.trim(),
      });
      message.success(`✅ AI已创建目标「${data.goal.title}」并生成了 ${data.tasks.length} 个今日任务！`);
      setAiCreateOpen(false);
      aiCreateForm.resetFields();
      fetchGoals();
    } catch (err: any) {
      message.error(err.response?.data?.detail || 'AI 创建失败，请描述得更具体一些');
    } finally {
      setAiCreating(false);
    }
  };

  const handleDelete = async (id: string) => {
    await api.delete(`/goals/${id}`);
    message.success('已删除');
    fetchGoals();
  };

  const openEditModal = (goal: Goal) => {
    setEditingGoal(goal);
    form.setFieldsValue({
      title: goal.title,
      description: goal.description,
      category: goal.category,
      intensity: goal.intensity,
      color: goal.color,
      date_range: goal.start_date && goal.end_date
        ? [dayjs(goal.start_date), dayjs(goal.end_date)]
        : undefined,
    });
    setModalOpen(true);
  };

  const categoryLabels: Record<string, string> = {
    fitness: '🏃 健身', study: '📚 学习', work: '💼 工作',
    creation: '🎨 创作', reading: '📖 阅读', life: '🌱 生活',
    health: '❤️ 健康', finance: '💰 理财', other: '📌 其他',
  };

  const intensityLabels: Record<string, string> = {
    easy: '🟢 轻松', medium: '🟡 适中', hard: '🔴 高强',
  };

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 16 }}>
        <Typography.Title level={4} style={{ margin: 0 }}>🎯 我的目标</Typography.Title>
        <Space>
          <Button icon={<BulbOutlined />} onClick={() => setAiCreateOpen(true)}>
            🤖 AI快速创建
          </Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => setModalOpen(true)}>
            手动创建
          </Button>
        </Space>
      </Row>

      {loading ? (
        <Spin style={{ display: 'block', margin: '40px auto' }} />
      ) : goals.length === 0 ? (
        <Empty description="还没有目标，输入一句话让AI帮你创建吧！">
          <Button type="primary" icon={<BulbOutlined />} size="large" onClick={() => setAiCreateOpen(true)}>
            🤖 AI快速创建目标
          </Button>
        </Empty>
      ) : (
        <Row gutter={[16, 16]}>
          {goals.map((goal) => (
            <Col xs={24} sm={12} lg={8} key={goal.id}>
              <Card
                style={{
                  borderTop: `4px solid ${goal.color || categoryColors[goal.category] || '#1890ff'}`,
                  cursor: 'pointer',
                  transition: 'box-shadow 0.3s',
                }}
                onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.15)'; }}
                onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.boxShadow = 'none'; }}
                actions={[
                  <Button type="text" icon={<ThunderboltOutlined />}
                    onClick={(e) => { e.stopPropagation(); setAiGoal(goal); }}
                    key="ai">
                    AI生成任务
                  </Button>,
                  <EditOutlined key="edit" onClick={(e) => { e.stopPropagation(); openEditModal(goal); }} />,
                  <DeleteOutlined key="delete" onClick={(e) => { e.stopPropagation(); handleDelete(goal.id); }} />,
                ]}
                onClick={() => setTreeGoal(goal)}
              >
                <div onClick={(e) => e.stopPropagation()}>
                  <Space>
                    <Tag color={goal.color || categoryColors[goal.category]}>
                      {categoryLabels[goal.category] || goal.category}
                    </Tag>
                    <Tag>
                      {intensityLabels[goal.intensity] || goal.intensity}
                    </Tag>
                  </Space>
                  <Typography.Title level={5} style={{ marginTop: 8 }}>
                    {goal.title}
                  </Typography.Title>
                  <Typography.Paragraph
                    ellipsis={{ rows: 2 }}
                    type="secondary"
                    style={{ marginBottom: 12 }}
                  >
                    {goal.description}
                  </Typography.Paragraph>
                  <Progress
                    percent={parseInt(goal.progress || '0')}
                    size="small"
                    strokeColor={goal.color || '#1890ff'}
                  />
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    {goal.start_date?.slice(0, 10)} ~ {goal.end_date?.slice(0, 10)}
                  </Typography.Text>
                  <div style={{ marginTop: 8, fontSize: 12, color: '#1890ff', opacity: 0.7 }}>
                    🗺️ 查看任务树 →
                  </div>
                </div>
              </Card>
            </Col>
          ))}
        </Row>
      )}

      {/* AI 快速创建目标弹窗 */}
      <Modal
        title={<span><BulbOutlined style={{ color: '#faad14' }} /> AI 快速创建目标</span>}
        open={aiCreateOpen}
        onCancel={() => setAiCreateOpen(false)}
        onOk={() => aiCreateForm.submit()}
        confirmLoading={aiCreating}
        okText="🤖 AI 智能创建"
        width={500}
      >
        <Form form={aiCreateForm} layout="vertical" onFinish={handleAiCreate}>
          <Form.Item name="text" label="描述你的目标" rules={[{ required: true, message: '请输入目标描述' }]}>
            <Input.TextArea
              rows={4}
              placeholder="例如：我想在两个月内开发一个微信记账小程序，支持语音和文字记账&#10;或者：三个月减重10公斤，每天跑步和做力量训练"
              size="large"
            />
          </Form.Item>
          <Typography.Text type="secondary">
            💡 AI 会自动分析你的描述，生成目标标题、分类、强度、起止日期，并自动创建今日任务
          </Typography.Text>
        </Form>
      </Modal>

      {/* 手动创建 / 编辑目标弹窗 */}
      <Modal
        title={editingGoal ? '✏️ 编辑目标' : '手动创建目标'}
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          setEditingGoal(null);
          form.resetFields();
        }}
        onOk={() => form.submit()}
        okText={editingGoal ? '保存修改' : '创建'}
        width={500}
      >
        <Form form={form} layout="vertical" onFinish={editingGoal ? handleUpdate : handleCreate}>
          <Form.Item name="title" label="目标名称" rules={[{ required: true }]}>
            <Input placeholder="例如：减重5kg" />
          </Form.Item>
          <Form.Item name="description" label="目标描述">
            <Input.TextArea rows={3} placeholder="详细描述你的目标" />
          </Form.Item>
          <Form.Item name="category" label="分类" initialValue="fitness">
            <Select>
              {Object.entries(categoryLabels).map(([k, v]) => (
                <Select.Option key={k} value={k}>{v}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="intensity" label="强度" initialValue="medium">
            <Select>
              {Object.entries(intensityLabels).map(([k, v]) => (
                <Select.Option key={k} value={k}>{v}</Select.Option>
              ))}
            </Select>
          </Form.Item>
          <Form.Item name="date_range" label="起止日期" rules={[{ required: true }]}>
            <DatePicker.RangePicker style={{ width: '100%' }} />
          </Form.Item>
        </Form>
      </Modal>

      {aiGoal && (
        <AiTaskGenerator
          goal={aiGoal}
          open={!!aiGoal}
          onClose={() => setAiGoal(null)}
          onTasksCreated={fetchGoals}
        />
      )}

      {treeGoal && (
        <GoalTaskTree
          goal={treeGoal}
          open={!!treeGoal}
          onClose={() => setTreeGoal(null)}
          onTaskToggled={fetchGoals}
        />
      )}
    </div>
  );
}
