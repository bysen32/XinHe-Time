import { useState, useRef, useEffect } from 'react';
import {
  Modal, Button, Input, Typography, Space, Tag, Spin, message,
  List, Card, Tooltip, Divider, Alert, Empty,
} from 'antd';
import {
  BulbOutlined, CheckCircleOutlined, SendOutlined,
  ClockCircleOutlined, ThunderboltOutlined, AimOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import api from '../../api/client';

const { TextArea } = Input;
const { Text, Title } = Typography;

interface Goal {
  id: string;
  title: string;
  color?: string;
  category?: string;
}

interface PreviewTask {
  title: string;
  description?: string;
  duration_min: number;
  start_time?: string;
  end_time?: string;
  date?: string;
}

interface AiTaskGeneratorProps {
  goal: Goal;
  open: boolean;
  onClose: () => void;
  onTasksCreated: () => void;
}

export default function AiTaskGenerator({ goal, open, onClose, onTasksCreated }: AiTaskGeneratorProps) {
  const [userInput, setUserInput] = useState('');
  const [previewTasks, setPreviewTasks] = useState<PreviewTask[]>([]);
  const [generatedDate, setGeneratedDate] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [confirmLoading, setConfirmLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<{ role: string; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // 重置状态
  useEffect(() => {
    if (open) {
      setUserInput('');
      setPreviewTasks([]);
      setGeneratedDate('');
      setShowPreview(false);
      setChatMessages([]);
      setChatInput('');
    }
  }, [open]);

  // 自动滚动到聊天底部
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // 生成预览
  const handlePreview = async () => {
    if (!userInput.trim()) {
      message.warning('请描述你想生成什么样的任务');
      return;
    }
    setPreviewLoading(true);
    try {
      const { data } = await api.post('/ai/preview-tasks', {
        goal_id: goal.id,
        message: userInput.trim(),
      });
      setPreviewTasks(data.tasks || []);
      setGeneratedDate(data.date || '');
      setShowPreview(true);
      setChatMessages([]); // 清空聊天记录
      message.success(`AI 已生成 ${data.tasks?.length || 0} 个任务预览`);
    } catch (err: any) {
      message.error(err.response?.data?.detail || 'AI 生成失败，请重试');
    } finally {
      setPreviewLoading(false);
    }
  };

  // 确认创建
  const handleConfirm = async () => {
    if (previewTasks.length === 0) return;
    setConfirmLoading(true);
    try {
      const { data } = await api.post('/ai/confirm-tasks', {
        goal_id: goal.id,
        tasks: previewTasks,
        date: generatedDate || undefined,
      });
      message.success(data.message || `✅ 已创建 ${previewTasks.length} 个任务！`);
      onTasksCreated();
      onClose();
    } catch (err: any) {
      message.error(err.response?.data?.detail || '创建失败');
    } finally {
      setConfirmLoading(false);
    }
  };

  // 对话调优 - 发送消息让AI调整
  const handleChatSend = async () => {
    if (!chatInput.trim()) return;
    const userMsg = chatInput.trim();
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setChatInput('');
    setChatLoading(true);

    try {
      // 把当前预览任务作为上下文传给chat
      const tasksContext = previewTasks.map((t, i) =>
        `${i + 1}. ${t.title} (${t.start_time || '??'} - ${(t.duration_min || 0) + (t.start_time ? `, ${t.duration_min}分钟` : `${t.duration_min}分钟`)})`
      ).join('\n');

      const { data } = await api.post('/ai/chat', {
        goal_id: goal.id,
        message: `当前预览的任务列表：\n${tasksContext}\n\n用户要求：${userMsg}\n\n请根据用户要求调整任务列表，以JSON格式返回调整后的任务数组（每个任务包含title, description, duration_min, start_time），不要其他内容。`,
      });

      const reply = data.reply || '';
      setChatMessages(prev => [...prev, { role: 'assistant', content: reply }]);

      // 尝试从回复中提取JSON任务列表来更新预览
      try {
        const jsonMatch = reply.match(/\[[\s\S]*?\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setPreviewTasks(parsed.map((t: any) => ({
              title: t.title || '任务',
              description: t.description || '',
              duration_min: t.duration_min || 30,
              start_time: t.start_time || '',
            })));
            message.success('✅ 已根据你的要求更新任务列表');
          }
        }
      } catch {
        // JSON解析失败时保持原预览不变
      }
    } catch (err: any) {
      message.error('对话失败，请重试');
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <Modal
      title={
        <Space>
          <BulbOutlined style={{ color: '#faad14' }} />
          <span>🤖 AI 智能生成任务 — {goal.title}</span>
        </Space>
      }
      open={open}
      onCancel={onClose}
      footer={showPreview ? [
        <Button key="back" onClick={() => setShowPreview(false)}>
          返回修改
        </Button>,
        <Button key="preview" onClick={handlePreview} loading={previewLoading} icon={<ThunderboltOutlined />}>
          重新生成
        </Button>,
        <Button key="confirm" type="primary" onClick={handleConfirm} loading={confirmLoading}
          icon={<CheckCircleOutlined />} disabled={previewTasks.length === 0}>
          确认创建 ({previewTasks.length} 个任务)
        </Button>,
      ] : [
        <Button key="cancel" onClick={onClose}>取消</Button>,
        <Button key="generate" type="primary" onClick={handlePreview} loading={previewLoading}
          icon={<ThunderboltOutlined />} disabled={!userInput.trim()}>
          AI 生成预览
        </Button>,
      ]}
      width={680}
      styles={{ body: { padding: '16px 24px', maxHeight: '65vh', overflow: 'auto' } }}
    >
      {!showPreview ? (
        /* ========== 第一步：输入需求 ========== */
        <div>
          <div style={{ marginBottom: 12 }}>
            <Text strong>描述你想要的任务：</Text>
            <Text type="secondary" style={{ marginLeft: 8 }}>
              （可指定日期、数量、重点内容等）
            </Text>
          </div>
          <TextArea
            value={userInput}
            onChange={e => setUserInput(e.target.value)}
            rows={4}
            placeholder={
              `例如：今天我想做3个健身任务，重点练上肢力量\n或者：帮我规划这周的学习计划，每天2小时\n或者：今天我要复习第三章和做练习题`
            }
            size="large"
          />
          <div style={{ marginTop: 12 }}>
            <Text type="secondary" style={{ fontSize: 13 }}>
              💡 描述越具体，AI 生成的任务越贴合你的需求
            </Text>
          </div>
          <div style={{ marginTop: 16, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['今天', '明天', '这周', '3个任务', '重点练力量', '轻松一点'].map(hint => (
              <Tag
                key={hint}
                style={{ cursor: 'pointer', padding: '2px 10px' }}
                onClick={() => setUserInput(prev => prev ? `${prev}，${hint}` : hint)}
              >
                + {hint}
              </Tag>
            ))}
          </div>
        </div>
      ) : (
        /* ========== 第二步：预览 + 对话调优 ========== */
        <div>
          {/* 预览任务列表 */}
          {previewTasks.length === 0 ? (
            <Empty description="暂无预览任务" image={Empty.PRESENTED_IMAGE_SIMPLE} />
          ) : (
            <>
              <Alert
                type="success"
                showIcon
                message={`🎯 已为「${goal.title}」生成 ${previewTasks.length} 个任务预览`}
                description={generatedDate ? `日期：${generatedDate}` : undefined}
                style={{ marginBottom: 12 }}
                closable
              />
              <List
                dataSource={previewTasks}
                renderItem={(task, idx) => (
                  <List.Item style={{ padding: '8px 0' }}>
                    <Card
                      size="small"
                      style={{
                        width: '100%',
                        borderLeft: `4px solid ${goal.color || '#1890ff'}`,
                        background: '#fafafa',
                      }}
                    >
                      <Space direction="vertical" style={{ width: '100%' }} size={2}>
                        <Space>
                          <Tag color="blue">#{idx + 1}</Tag>
                          <Text strong>{task.title}</Text>
                          {task.start_time && (
                            <Tag icon={<ClockCircleOutlined />} style={{ marginLeft: 4 }}>
                              {task.start_time}{task.duration_min ? ` (${task.duration_min}分钟)` : ''}
                            </Tag>
                          )}
                          {!task.start_time && (
                            <Tag>{task.duration_min}分钟</Tag>
                          )}
                        </Space>
                        {task.description && (
                          <Text type="secondary" style={{ fontSize: 13, marginLeft: 36 }}>
                            {task.description}
                          </Text>
                        )}
                      </Space>
                    </Card>
                  </List.Item>
                )}
                style={{ maxHeight: 240, overflow: 'auto' }}
              />
            </>
          )}

          <Divider style={{ margin: '12px 0', fontSize: 12, color: '#999' }}>
            💬 不满意？在下方输入调整要求
          </Divider>

          {/* 对话记录 */}
          {chatMessages.length > 0 && (
            <div style={{
              maxHeight: 180, overflow: 'auto',
              marginBottom: 8, padding: '8px 12px',
              background: '#f0f5ff', borderRadius: 8,
            }}>
              {chatMessages.map((msg, i) => (
                <div key={i} style={{
                  marginBottom: 6,
                  textAlign: msg.role === 'user' ? 'right' : 'left',
                }}>
                  <Tag style={{
                    background: msg.role === 'user' ? '#e6f7ff' : '#f6ffed',
                    borderColor: msg.role === 'user' ? '#91d5ff' : '#b7eb8f',
                    whiteSpace: 'pre-wrap', maxWidth: '100%',
                    padding: '4px 10px',
                  }}>
                    <Text style={{ fontSize: 13 }}>{msg.content}</Text>
                  </Tag>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
          )}

          {/* 聊天输入 */}
          <Space.Compact style={{ width: '100%' }}>
            <Input
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              placeholder="例如：把第一个任务改成下午2点 / 再加一个阅读任务 / 全部往前调1小时"
              onPressEnter={handleChatSend}
              size="middle"
              disabled={chatLoading}
            />
            <Button
              type="primary"
              icon={chatLoading ? <Spin size="small" /> : <SendOutlined />}
              onClick={handleChatSend}
              loading={chatLoading}
              disabled={!chatInput.trim()}
            />
          </Space.Compact>
          <Text type="secondary" style={{ fontSize: 12, display: 'block', marginTop: 4 }}>
            AI 会根据你的调整要求更新预览任务列表
          </Text>
        </div>
      )}
    </Modal>
  );
}
