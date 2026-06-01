import { useState, useEffect, useCallback } from 'react';
import {
  Typography, Card, Table, Tag, Button, Space, message, Popconfirm, Spin, Empty,
} from 'antd';
import { DeleteOutlined, ReloadOutlined, ThunderboltOutlined } from '@ant-design/icons';
import api from '../../api/client';

const { Text, Title } = Typography;

interface Habit {
  id: string;
  keyword: string;
  category: string;
  typical_time: string;
  typical_duration_min: number;
  confidence: number;
  sample_count: number;
  last_used: string | null;
}

export default function HabitsPage() {
  const [habits, setHabits] = useState<Habit[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchHabits = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/habits');
      setHabits(Array.isArray(data) ? data : []);
    } catch {
      setHabits([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchHabits(); }, [fetchHabits]);

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/habits/${id}`);
      message.success('已删除习惯');
      fetchHabits();
    } catch {
      message.error('删除失败');
    }
  };

  const handleClearAll = async () => {
    try {
      await api.delete('/habits');
      message.success('已清空所有习惯');
      fetchHabits();
    } catch {
      message.error('清空失败');
    }
  };

  const confidenceColor = (c: number) => {
    if (c >= 0.8) return 'success';
    if (c >= 0.5) return 'processing';
    if (c >= 0.3) return 'warning';
    return 'default';
  };

  const columns = [
    {
      title: '关键词',
      dataIndex: 'keyword',
      key: 'keyword',
      render: (kw: string) => (
        <Tag icon={<ThunderboltOutlined />} color="blue" style={{ fontSize: 13, padding: '2px 8px' }}>
          {kw}
        </Tag>
      ),
    },
    {
      title: '类别',
      dataIndex: 'category',
      key: 'category',
      render: (cat: string) => {
        const colorMap: Record<string, string> = {
          fitness: 'green', study: 'blue', work: 'orange', life: 'cyan',
          health: 'red', reading: 'brown', finance: 'gold', creation: 'purple',
        };
        return <Tag color={colorMap[cat] || 'default'}>{cat}</Tag>;
      },
    },
    {
      title: '习惯时间',
      dataIndex: 'typical_time',
      key: 'typical_time',
      render: (t: string, record: Habit) => (
        <Text strong style={{ fontSize: 15, color: '#1890ff' }}>
          {t}
          <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
            {record.typical_duration_min}分钟
          </Text>
        </Text>
      ),
    },
    {
      title: '置信度',
      dataIndex: 'confidence',
      key: 'confidence',
      render: (c: number) => (
        <Tag color={confidenceColor(c)}>
          {Math.round(c * 100)}%
        </Tag>
      ),
    },
    {
      title: '样本数',
      dataIndex: 'sample_count',
      key: 'sample_count',
      render: (n: number) => <Text>{n}次</Text>,
    },
    {
      title: '操作',
      key: 'action',
      render: (_: any, record: Habit) => (
        <Popconfirm
          title="删除此习惯？"
          onConfirm={() => handleDelete(record.id)}
          okText="删除"
          cancelText="取消"
        >
          <Button type="link" danger size="small" icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <div>
          <Title level={4} style={{ margin: 0 }}>🧠 学习到的习惯</Title>
          <Text type="secondary">
            系统从你完成的任务中自动学习时间规律，用于优化 AI 任务生成的时间安排
          </Text>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={fetchHabits}>刷新</Button>
          <Popconfirm
            title="确定清空所有习惯数据？"
            description="AI 将重新学习你的时间规律"
            onConfirm={handleClearAll}
            okText="清空"
            cancelText="取消"
          >
            <Button danger>清空所有</Button>
          </Popconfirm>
        </Space>
      </div>

      <Spin spinning={loading}>
        {habits.length === 0 ? (
          <Card>
            <Empty
              description={
                <span>
                  还没有学到习惯 🧐<br />
                  <Text type="secondary">完成任务时系统会自动学习你的时间规律</Text>
                </span>
              }
              image={Empty.PRESENTED_IMAGE_SIMPLE}
            />
          </Card>
        ) : (
          <Card>
            {/* 习惯信心度图例 */}
            <div style={{ marginBottom: 12, display: 'flex', gap: 16, flexWrap: 'wrap' }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                ⭐⭐⭐ = 高度确信 (≥80%)
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                ⭐⭐ = 中等确信 (≥50%)
              </Text>
              <Text type="secondary" style={{ fontSize: 12 }}>
                ⭐ = 初步学习 (≥30%)
              </Text>
            </div>
            <Table
              dataSource={habits}
              columns={columns}
              rowKey="id"
              pagination={{ pageSize: 20, size: 'small' }}
              size="small"
            />
          </Card>
        )}
      </Spin>
    </div>
  );
}
