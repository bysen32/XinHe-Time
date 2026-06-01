import { useState } from 'react';
import {
  Typography, Card, Button, Space, message, Modal, Descriptions, Row, Col, Statistic,
} from 'antd';
import {
  DeleteOutlined, WarningOutlined, ClearOutlined,
  ReloadOutlined, BugOutlined, CheckCircleOutlined,
} from '@ant-design/icons';
import api from '../../api/client';

const { Title, Text, Paragraph } = Typography;

export default function TestPage() {
  const [clearing, setClearing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState<any>(null);

  // 获取统计数据
  const fetchStats = async () => {
    setLoading(true);
    try {
      let goals: any[] = [];
      let tasks: any[] = [];
      try {
        const g = await api.get('/goals');
        goals = g.data || [];
      } catch {}
      try {
        const t = await api.get('/tasks');
        tasks = t.data || [];
      } catch {}
      setStats({
        goals: goals.length,
        tasks: tasks.length,
        doneTasks: tasks.filter((t: any) => t.status === 'done').length,
        totalMinutes: tasks.reduce((s: number, t: any) => s + (t.duration_min || 0), 0),
      });
    } catch {
      message.error('获取统计失败');
    } finally {
      setLoading(false);
    }
  };

  // 一键清空
  const handleClearAll = async () => {
    setClearing(true);
    try {
      await api.post('/tasks/clear-all');
      message.success('✅ 所有目标、任务和进度数据已清空！');
      setStats(null);
    } catch (err: any) {
      message.error(err.response?.data?.detail || '清空失败');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div>
      <Title level={4}>
        <BugOutlined /> 功能测试面板
      </Title>
      <Paragraph type="secondary">
        此页面用于开发和测试目的，包含数据操作工具。
      </Paragraph>

      {/* 统计卡片 */}
      <Card
        title="📊 当前数据概览"
        size="small"
        style={{ marginBottom: 16 }}
        extra={
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={fetchStats}
            loading={loading}
          >
            刷新
          </Button>
        }
      >
        {stats ? (
          <Row gutter={[16, 16]}>
            <Col span={6}>
              <Statistic title="目标数" value={stats.goals} suffix="个" />
            </Col>
            <Col span={6}>
              <Statistic title="总任务" value={stats.tasks} suffix="个" />
            </Col>
            <Col span={6}>
              <Statistic
                title="已完成"
                value={stats.doneTasks}
                suffix={`/ ${stats.tasks}`}
                valueStyle={{ color: stats.doneTasks > 0 ? '#52c41a' : undefined }}
              />
            </Col>
            <Col span={6}>
              <Statistic title="总时长" value={stats.totalMinutes} suffix="分钟" />
            </Col>
          </Row>
        ) : (
          <div style={{ textAlign: 'center', padding: '12px 0' }}>
            <Button type="dashed" onClick={fetchStats}>
              点击加载数据统计
            </Button>
          </div>
        )}
      </Card>

      {/* 清空数据 */}
      <div style={{ marginTop: 24 }}>
        <Card
          size="small"
          style={{
            border: '1px solid #ff4d4f',
            background: '#fff2f0',
          }}
        >
          <Row align="middle" gutter={[16, 12]}>
            <Col>
              <WarningOutlined style={{ fontSize: 24, color: '#ff4d4f' }} />
            </Col>
            <Col flex="auto">
              <Text strong style={{ color: '#cf1322', fontSize: 15 }}>
                ⚠️ 危险操作
              </Text>
              <br />
              <Text type="secondary" style={{ fontSize: 12 }}>
                清空当前用户的所有目标、任务、属性点、职业进度数据。此操作不可撤销！
              </Text>
            </Col>
            <Col>
              <Button
                type="primary"
                danger
                icon={<ClearOutlined />}
                size="large"
                loading={clearing}
                onClick={() => {
                  Modal.confirm({
                    title: <span style={{ color: '#ff4d4f' }}>⚠️ 确认清空所有数据？</span>,
                    icon: <WarningOutlined style={{ color: '#ff4d4f' }} />,
                    content: (
                      <div>
                        <Text type="danger" strong>此操作将永久删除以下数据：</Text>
                        <div style={{ margin: '12px 0', lineHeight: 2 }}>
                          <div>🗑️ 所有目标</div>
                          <div>🗑️ 所有任务及奖励记录</div>
                          <div>🗑️ 所有属性点数据</div>
                          <div>🗑️ 所有职业进度与里程碑</div>
                        </div>
                        <Text type="warning" style={{ fontSize: 12 }}>
                          此操作不可撤销！
                        </Text>
                      </div>
                    ),
                    okText: '确认清空',
                    okButtonProps: { danger: true },
                    cancelText: '取消',
                    onOk: handleClearAll,
                  });
                }}
              >
                一键清空所有数据
              </Button>
            </Col>
          </Row>
        </Card>
      </div>
    </div>
  );
}
