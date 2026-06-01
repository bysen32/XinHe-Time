import { useState, useEffect, useCallback } from 'react';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { Layout, Typography, Badge, message } from 'antd';
import {
  CalendarOutlined,
  AimOutlined,
  UserOutlined,
  BarChartOutlined,
  UnorderedListOutlined,
  PlusOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/authStore';
import api from '../../api/client';

const { Text } = Typography;

// ==================== 底部Tab项 ====================
const TABS = [
  { key: '/', icon: UnorderedListOutlined, label: '今天', badgeKey: 'today' },
  { key: '/calendar', icon: CalendarOutlined, label: '日历', badgeKey: null },
  { key: '/goals', icon: AimOutlined, label: '目标', badgeKey: null },
  { key: '/stats', icon: BarChartOutlined, label: '统计', badgeKey: null },
  { key: '/profile', icon: UserOutlined, label: '我的', badgeKey: null },
];

export default function MobileLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore();
  const [todayCount, setTodayCount] = useState(0);

  // 加载今日未完成任务数（显示在Tab角标）
  const fetchTodayCount = useCallback(async () => {
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { data } = await api.get('/tasks', {
        params: { date_from: today, date_to: today, status: 'pending' },
      });
      setTodayCount(Array.isArray(data) ? data.filter((t: any) => t.status !== 'done').length : 0);
    } catch {}
  }, []);

  useEffect(() => { fetchTodayCount(); }, [fetchTodayCount]);

  // 判断当前Tab是否激活
  const activeKey = '/' + location.pathname.split('/')[1];
  const mainActive = location.pathname === '/' ? '/' : activeKey;

  return (
    <Layout style={{ 
      minHeight: '100vh', 
      maxWidth: '100vw', 
      background: '#f5f5f5',
      display: 'flex',
      flexDirection: 'column',
    }}>
      {/* ========== 紧凑顶栏 ========== */}
      <div style={{
        height: 48,
        background: '#fff',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 16px',
        borderBottom: '1px solid #f0f0f0',
        position: 'sticky',
        top: 0,
        zIndex: 100,
        flexShrink: 0,
      }}>
        <Text strong style={{ fontSize: 17 }}>⏰ 时间管理</Text>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {user && (
            <Text style={{ fontSize: 13, color: '#999' }} onClick={() => navigate('/profile')}>
              {user.username || '用户'}
            </Text>
          )}
        </div>
      </div>

      {/* ========== 内容区域 ========== */}
      <div style={{ flex: 1, overflow: 'auto', padding: '0 0 56px 0' }}>
        <Outlet />
      </div>

      {/* ========== FAB 悬浮按钮 ========== */}
      <div
        onClick={() => navigate('/calendar?addTask=1')}
        style={{
          position: 'fixed',
          bottom: 72,
          right: 20,
          width: 52,
          height: 52,
          borderRadius: '50%',
          background: '#1677ff',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 4px 12px rgba(22,119,255,0.4)',
          cursor: 'pointer',
          zIndex: 200,
          fontSize: 24,
          transition: 'transform 0.2s',
        }}
        onPointerDown={(e) => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(0.92)';
        }}
        onPointerUp={(e) => {
          (e.currentTarget as HTMLElement).style.transform = 'scale(1)';
        }}
      >
        <PlusOutlined />
      </div>

      {/* ========== 底部Tab栏 ========== */}
      <div style={{
        position: 'fixed',
        bottom: 0,
        left: 0,
        right: 0,
        height: 56,
        background: '#fff',
        borderTop: '1px solid #f0f0f0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-around',
        zIndex: 100,
        paddingBottom: 0,
      }}>
        {TABS.map(({ key, icon: Icon, label, badgeKey }) => {
          const isActive = mainActive === key;
          const count = badgeKey === 'today' ? todayCount : 0;
          return (
            <div
              key={key}
              onClick={() => navigate(key)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 2,
                padding: '4px 12px',
                cursor: 'pointer',
                color: isActive ? '#1677ff' : '#8c8c8c',
                position: 'relative',
                minWidth: 56,
              }}
            >
              <Badge count={count} size="small" offset={[2, -2]}>
                <Icon style={{ fontSize: 22, color: isActive ? '#1677ff' : '#8c8c8c' }} />
              </Badge>
              <Text style={{
                fontSize: 10,
                color: isActive ? '#1677ff' : '#8c8c8c',
                lineHeight: '14px',
              }}>
                {label}
              </Text>
              {isActive && (
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: '20%',
                  right: '20%',
                  height: 2,
                  background: '#1677ff',
                  borderRadius: '0 0 2px 2px',
                }} />
              )}
            </div>
          );
        })}
      </div>
    </Layout>
  );
}
