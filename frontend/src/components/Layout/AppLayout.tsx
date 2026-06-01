import { useState } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Menu, Avatar, Typography } from 'antd';
import {
  CalendarOutlined,
  AimOutlined,
  UserOutlined,
  ShopOutlined,
  BarChartOutlined,
  ThunderboltOutlined,
  LogoutOutlined,
  SettingOutlined,
  BugOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/authStore';

const { Header, Sider, Content } = Layout;

export default function AppLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [collapsed, setCollapsed] = useState(false);

  const menuItems = [
    { key: '/', icon: <UnorderedListOutlined />, label: '今天' },
    { key: '/calendar', icon: <CalendarOutlined />, label: '日历' },
    { key: '/goals', icon: <AimOutlined />, label: '目标' },
    { key: '/marketplace', icon: <ShopOutlined />, label: '模板市场' },
    { key: '/stats', icon: <BarChartOutlined />, label: '数据统计' },
    { key: '/habits', icon: <ThunderboltOutlined />, label: '🧠 习惯' },
    { key: '/profile', icon: <UserOutlined />, label: '个人中心' },
    ...(user?.is_admin ? [{ key: '/admin', icon: <SettingOutlined />, label: '🔐 管理后台' }] : []),
    { key: '/test', icon: <BugOutlined />, label: '🧪 测试' },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        style={{ background: '#fff' }}
      >
        <div style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center', borderBottom: '1px solid #f0f0f0' }}>
          <Typography.Title level={4} style={{ margin: 0 }}>
            {collapsed ? '⏰' : '时间管理APP'}
          </Typography.Title>
        </div>
        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0 }}
        />
      </Sider>
      <Layout>
        <Header style={{
          background: '#fff',
          padding: '0 24px',
          display: 'flex',
          justifyContent: 'flex-end',
          alignItems: 'center',
          borderBottom: '1px solid #f0f0f0',
        }}>
          <Avatar icon={<UserOutlined />} style={{ marginRight: 8 }} />
          <span style={{ marginRight: 16 }}>{user?.username || '用户'}</span>
          <LogoutOutlined onClick={logout} style={{ cursor: 'pointer', color: '#999' }} />
        </Header>
        <Content style={{ margin: 24, padding: 24, background: '#fff', borderRadius: 8 }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
}
