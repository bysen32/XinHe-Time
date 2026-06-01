import { useState, useEffect } from 'react';
import {
  Typography, Row, Col, Card, Progress, Tag, Spin, Divider, Statistic,
  Button, Select, message,
} from 'antd';
import {
  TrophyOutlined, StarOutlined, SwapOutlined,
} from '@ant-design/icons';
import api from '../../api/client';

interface AttributeSet {
  strength: number;
  charm: number;
  vitality: number;
  knowledge: number;
  endurance: number;
  wisdom: number;
  total_points: number;
}

interface CareerInfo {
  code: string;
  name: string;
  icon: string;
  level: number;
  level_name: string;
  stars: number;
  main_attr: number;
  main_attr_name: string;
  next_level_at: number;
  progress_pct: number;
  is_current: boolean;
  tasks_completed: number;
}

interface ProfileData {
  attributes: AttributeSet;
  current_career: CareerInfo;
  careers: CareerInfo[];
  goals_count: number;
  tasks_done: number;
}

const ATTR_CONFIG = [
  { key: 'strength', label: '💪 力量', color: '#f5222d' },
  { key: 'charm', label: '🎭 魅力', color: '#eb2f96' },
  { key: 'vitality', label: '⚡ 活力', color: '#faad14' },
  { key: 'knowledge', label: '📖 学识', color: '#1890ff' },
  { key: 'endurance', label: '🛡️ 耐力', color: '#52c41a' },
  { key: 'wisdom', label: '💎 智慧', color: '#722ed1' },
];

export default function ProfilePage() {
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);

  const fetchProfile = () => {
    setLoading(true);
    api.get('/profile/').then(({ data }) => {
      setProfile(data);
    }).catch(() => {
      // Fallback to auth/me if profile endpoint not available yet
      api.get('/auth/me').then(({ data }) => {
        setProfile(data as any);
      });
    }).finally(() => setLoading(false));
  };

  useEffect(() => { fetchProfile(); }, []);

  const handleSwitchCareer = async (code: string) => {
    setSwitching(true);
    try {
      await api.post('/profile/career/switch', { career_code: code });
      message.success('职业切换成功！');
      fetchProfile();
    } catch {
      message.error('切换失败');
    } finally {
      setSwitching(false);
    }
  };

  if (loading) return <Spin style={{ display: 'block', margin: '40px auto' }} />;
  if (!profile || !profile.attributes) {
    return <Typography.Text>加载失败</Typography.Text>;
  }

  const { attributes, current_career, careers } = profile;

  return (
    <div>
      <Row gutter={[16, 16]}>
        {/* 角色信息 */}
        <Col xs={24} lg={8}>
          <Card title="👤 角色信息">
            <div style={{ textAlign: 'center', marginBottom: 16 }}>
              <Typography.Title level={2} style={{ margin: 0 }}>
                {current_career?.icon || '⚔️'}
              </Typography.Title>
              <Typography.Title level={4} style={{ margin: '8px 0 0' }}>
                {current_career?.level_name} {current_career?.name || '冒险者'}
              </Typography.Title>
              <Typography.Text type="secondary">
                Lv.{current_career?.level} · {'⭐'.repeat(Math.max(0, current_career?.stars || 0))}
              </Typography.Text>
            </div>
            <Divider />
            <Statistic
              title="总属性点"
              value={attributes.total_points}
              prefix={<StarOutlined />}
              valueStyle={{ color: '#722ed1' }}
            />
            <Statistic
              title="完成任务"
              value={profile.tasks_done}
              prefix={<TrophyOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
            <Divider />
            <Typography.Text type="secondary">🎯 目标数：{profile.goals_count}</Typography.Text>
          </Card>
        </Col>

        {/* 六维属性 */}
        <Col xs={24} lg={8}>
          <Card title="📊 六维属性">
            {ATTR_CONFIG.map((attr) => {
              const val = (attributes as any)[attr.key] || 0;
              return (
                <div key={attr.key} style={{ marginBottom: 12 }}>
                  <Row justify="space-between">
                    <Col><Tag color={attr.color}>{attr.label}</Tag></Col>
                    <Col><Typography.Text strong>{val}</Typography.Text></Col>
                  </Row>
                  <Progress
                    percent={Math.min((val / 200) * 100, 100)}
                    strokeColor={attr.color}
                    size="small"
                    format={() => `${val}`}
                  />
                </div>
              );
            })}
          </Card>
        </Col>

        {/* 职业进度 */}
        <Col xs={24} lg={8}>
          <Card
            title="🎮 转职进度"
            extra={
              current_career && (
                <Typography.Text type="secondary">
                  当前：{current_career.icon} {current_career.level_name} {current_career.name}
                </Typography.Text>
              )
            }
          >
            {careers?.map((career) => (
              <div
                key={career.code}
                style={{
                  marginBottom: 12,
                  padding: 8,
                  borderRadius: 6,
                  background: career.is_current ? '#f6ffed' : 'transparent',
                  border: career.is_current ? '1px solid #b7eb8f' : 'none',
                  cursor: 'pointer',
                }}
                onClick={() => !career.is_current && handleSwitchCareer(career.code)}
              >
                <Row justify="space-between" align="middle">
                  <Col>
                    <Typography.Text strong>
                      {career.icon} {career.name}
                    </Typography.Text>
                    {career.is_current && (
                      <Tag color="green" style={{ marginLeft: 4 }}>当前</Tag>
                    )}
                  </Col>
                  <Col>
                    <Typography.Text type="secondary">
                      Lv.{career.level} {'⭐'.repeat(career.stars || 0)}
                    </Typography.Text>
                  </Col>
                </Row>
                <Progress
                  percent={Math.round(career.progress_pct)}
                  size="small"
                  style={{ marginTop: 4 }}
                  format={() => `${career.main_attr}/${career.next_level_at}`}
                />
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  主属性：{career.main_attr} | 任务数：{career.tasks_completed}
                </Typography.Text>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {/* 成就徽章 */}
      <Card title="🏆 成就徽章" style={{ marginTop: 16 }}>
        <Row gutter={[16, 16]}>
          {careers?.filter(c => c.level >= 1).map(c => (
            <Col key={c.code}>
              <Card size="small" style={{ textAlign: 'center', minWidth: 100 }}>
                <Typography.Title level={3} style={{ margin: 0 }}>
                  {c.icon}
                </Typography.Title>
                <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                  {c.level_name} {c.name}
                </Typography.Text>
              </Card>
            </Col>
          ))}
          {(!careers || careers.filter(c => c.level >= 1).length === 0) && (
            <Col span={24}>
              <Typography.Text type="secondary">完成更多任务来解锁成就徽章</Typography.Text>
            </Col>
          )}
        </Row>
      </Card>
    </div>
  );
}
