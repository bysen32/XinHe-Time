import { useState, useEffect } from 'react';
import {
  Typography, Card, Row, Col, Table, Statistic, Tag, Spin,
} from 'antd';
import {
  TeamOutlined, ThunderboltOutlined, DollarOutlined, RiseOutlined,
} from '@ant-design/icons';
import api from '../../api/client';

export default function AdminDashboard() {
  const [dashboard, setDashboard] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      api.get('/admin/dashboard'),
      api.get('/admin/users'),
    ]).then(([dash, userList]) => {
      setDashboard(dash.data);
      setUsers(userList.data.users || []);
    }).finally(() => setLoading(false));
  }, []);

  const columns = [
    { title: '用户名', dataIndex: 'username', key: 'username' },
    { title: '邮箱', dataIndex: 'email', key: 'email' },
    {
      title: '属性点', dataIndex: 'total_points', key: 'total_points',
      sorter: (a: any, b: any) => a.total_points - b.total_points,
    },
    {
      title: 'Token', dataIndex: 'total_tokens', key: 'total_tokens',
      render: (v: number) => v > 1000 ? `${(v / 1000).toFixed(1)}K` : v,
      sorter: (a: any, b: any) => a.total_tokens - b.total_tokens,
    },
    {
      title: '状态', dataIndex: 'is_active', key: 'is_active',
      render: (v: boolean) => v ? <Tag color="green">正常</Tag> : <Tag color="red">禁用</Tag>,
    },
    { title: '注册时间', dataIndex: 'created_at', key: 'created_at', render: (v: string) => v?.slice(0, 10) },
  ];

  if (loading) return <Spin style={{ display: 'block', margin: '40px auto' }} />;

  return (
    <div>
      <Typography.Title level={4}>🔐 管理后台</Typography.Title>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="总用户" value={dashboard?.total_users || 0} prefix={<TeamOutlined />} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="今日活跃" value={dashboard?.active_today || 0} prefix={<ThunderboltOutlined />} valueStyle={{ color: '#1890ff' }} />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="本月Token" value={dashboard?.month_tokens || 0} prefix={<RiseOutlined />} suffix="K" />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic title="本月费用" value={dashboard?.month_cost || 0} prefix={<DollarOutlined />} precision={2} />
          </Card>
        </Col>
      </Row>

      <Card title="👥 用户列表">
        <Table
          dataSource={users}
          columns={columns}
          rowKey="id"
          pagination={{ pageSize: 10 }}
          size="small"
        />
      </Card>
    </div>
  );
}
