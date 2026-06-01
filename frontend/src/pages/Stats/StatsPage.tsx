import { useState, useEffect } from 'react';
import {
  Typography, Row, Col, Card, Statistic, Spin, Select, Empty, Table, Tag,
} from 'antd';
import {
  CheckCircleOutlined, CalendarOutlined, ThunderboltOutlined,
  TrophyOutlined, RiseOutlined, FireOutlined,
} from '@ant-design/icons';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip as ReTooltip, ResponsiveContainer, PieChart, Pie, Cell,
  AreaChart, Area,
} from 'recharts';
import dayjs from 'dayjs';
import api from '../../api/client';

const { Title, Text } = Typography;

// ==================== 热力图组件 ====================

function Heatmap({ data, since }: { data: Record<string, any>; since: string }) {
  const start = dayjs(since);
  const end = dayjs();
  const days = end.diff(start, 'day') + 1;
  const weeks = Math.ceil(days / 7);

  const getIntensity = (dateStr: string): number => {
    return data[dateStr]?.intensity || 0;
  };

  const getColor = (intensity: number): string => {
    const colors = ['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'];
    return colors[Math.min(Math.floor(intensity), 4)];
  };

  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'flex', gap: 3, minWidth: weeks * 14 }}>
        {Array.from({ length: weeks }).map((_, w) => (
          <div key={w} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            {Array.from({ length: 7 }).map((_, d) => {
              const dayIndex = w * 7 + d;
              const date = start.add(dayIndex, 'day');
              const dateStr = date.format('YYYY-MM-DD');
              const intensity = dayIndex < days ? getIntensity(dateStr) : -1;

              return (
                <div
                  key={d}
                  title={intensity >= 0 ? `${dateStr}: ${data[dateStr]?.done || 0} done` : ''}
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: 2,
                    backgroundColor: intensity >= 0 ? getColor(intensity) : 'transparent',
                    cursor: intensity >= 0 ? 'pointer' : 'default',
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 4 }}>
        <Text type="secondary" style={{ fontSize: 12 }}>Less</Text>
        {['#ebedf0', '#9be9a8', '#40c463', '#30a14e', '#216e39'].map((c) => (
          <div key={c} style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: c }} />
        ))}
        <Text type="secondary" style={{ fontSize: 12 }}>More</Text>
      </div>
    </div>
  );
}

// ==================== 分类饼图颜色 ====================

const CATEGORY_COLORS: Record<string, string> = {
  fitness: '#52c41a',
  study: '#1890ff',
  work: '#722ed1',
  creation: '#eb2f96',
  reading: '#fa8c16',
};

const CATEGORY_LABELS: Record<string, string> = {
  fitness: '健身', study: '学习', work: '工作',
  creation: '创作', reading: '阅读',
};

// ==================== 属性标签 ====================

const ATTR_LABELS: Record<string, { label: string; color: string }> = {
  strength: { label: '💪 力量', color: '#f5222d' },
  charm: { label: '🌸 魅力', color: '#eb2f96' },
  vitality: { label: '❤️ 活力', color: '#52c41a' },
  knowledge: { label: '📚 知识', color: '#1890ff' },
  endurance: { label: '🏃 耐力', color: '#fa8c16' },
  wisdom: { label: '🧠 智慧', color: '#722ed1' },
};

// ==================== 主页面 ====================

export default function StatsPage() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<any>(null);
  const [dailyData, setDailyData] = useState<any[]>([]);
  const [heatmapData, setHeatmapData] = useState<any>(null);
  const [attrData, setAttrData] = useState<any>(null);
  const [categoryData, setCategoryData] = useState<any[]>([]);
  const [days, setDays] = useState(30);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [s, d, h, a, c] = await Promise.all([
          api.get('/stats/summary'),
          api.get('/stats/daily', { params: { days } }),
          api.get('/stats/heatmap', { params: { months: 6 } }),
          api.get('/stats/attributes', { params: { days } }),
          api.get('/stats/categories'),
        ]);
        setSummary(s.data);
        setDailyData(d.data.data || []);
        setHeatmapData(h.data);
        setAttrData(a.data);
        setCategoryData(c.data.categories || []);
      } catch (err) {
        console.error('Stats fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [days]);

  if (loading) return <Spin style={{ display: 'block', margin: '60px auto' }} />;

  // ==================== 属性趋势 ====================

  const attrLineData = attrData?.daily || [];
  const attrKeys = ['strength', 'charm', 'vitality', 'knowledge', 'endurance', 'wisdom'];
  const attrColors = ['#f5222d', '#eb2f96', '#52c41a', '#1890ff', '#fa8c16', '#722ed1'];

  // ==================== 分类饼图 ====================

  const pieData = categoryData
    .filter((c: any) => c.total > 0)
    .map((c: any) => ({
      name: c.label,
      value: c.total,
      done: c.done,
      rate: c.rate,
      color: CATEGORY_COLORS[c.category] || '#999',
    }));

  return (
    <div>
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={3} style={{ margin: 0 }}>📊 数据统计</Title>
          <Text type="secondary">查看你的时间管理成果和成长轨迹</Text>
        </Col>
        <Col>
          <Select
            value={days}
            onChange={setDays}
            style={{ width: 120 }}
            options={[
              { value: 7, label: '近7天' },
              { value: 30, label: '近30天' },
              { value: 90, label: '近90天' },
              { value: 365, label: '近一年' },
            ]}
          />
        </Col>
      </Row>

      {/* 概览卡片 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="总任务"
              value={summary?.total_tasks || 0}
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="完成率"
              value={summary?.completion_rate || 0}
              suffix="%"
              prefix={<RiseOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="当前连续"
              value={summary?.current_streak || 0}
              suffix="天"
              prefix={<FireOutlined />}
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card>
            <Statistic
              title="总属性点"
              value={summary?.total_points || 0}
              prefix={<TrophyOutlined />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 今日/本周 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={12}>
          <Card size="small" title="📅 今日">
            <Row gutter={8}>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>任务</Text>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.today_total || 0}</div>
              </Col>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>完成</Text>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>{summary?.today_done || 0}</div>
              </Col>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>完成率</Text>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.today_rate || 0}%</div>
              </Col>
            </Row>
          </Card>
        </Col>
        <Col xs={12}>
          <Card size="small" title="📅 本周">
            <Row gutter={8}>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>任务</Text>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.week_total || 0}</div>
              </Col>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>完成</Text>
                <div style={{ fontSize: 28, fontWeight: 700, color: '#52c41a' }}>{summary?.week_done || 0}</div>
              </Col>
              <Col span={8} style={{ textAlign: 'center' }}>
                <Text type="secondary" style={{ fontSize: 12 }}>完成率</Text>
                <div style={{ fontSize: 28, fontWeight: 700 }}>{summary?.week_rate || 0}%</div>
              </Col>
            </Row>
          </Card>
        </Col>
      </Row>

      {/* 热力图 */}
      <Card title="🔥 习惯热力图" style={{ marginBottom: 24 }}>
        {heatmapData?.data ? (
          <Heatmap data={heatmapData.data} since={heatmapData.since} />
        ) : (
          <Empty description="暂无数据" />
        )}
      </Card>

      {/* 每日完成趋势 */}
      <Card
        title="📈 每日完成趋势"
        style={{ marginBottom: 24 }}
        extra={
          <Select
            value={days}
            onChange={setDays}
            size="small"
            style={{ width: 100 }}
            options={[
              { value: 7, label: '7天' },
              { value: 30, label: '30天' },
              { value: 90, label: '90天' },
            ]}
          />
        }
      >
        {dailyData.length === 0 ? (
          <Empty description="暂无数据" />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={dailyData}>
              <defs>
                <linearGradient id="doneGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#52c41a" stopOpacity={0.3} />
                  <stop offset="95%" stopColor="#52c41a" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis
                dataKey="date"
                tickFormatter={(v: string) => dayjs(v).format('M/D')}
                fontSize={12}
                stroke="#999"
              />
              <YAxis fontSize={12} stroke="#999" />
              <ReTooltip
                formatter={(value: number, name: string) => [
                  value, name === 'done' ? '完成' : name === 'total' ? '总计' : '分钟'
                ]}
                labelFormatter={(label: string) => dayjs(label).format('YYYY年M月D日')}
              />
              <Area type="monotone" dataKey="total" stroke="#d9d9d9" fill="#fafafa" name="total" />
              <Area type="monotone" dataKey="done" stroke="#52c41a" fill="url(#doneGrad)" name="done" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </Card>

      {/* 属性趋势 */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} lg={16}>
          <Card title="🏆 属性成长趋势">
            {attrLineData.length === 0 ? (
              <Empty description="暂无属性数据" />
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={attrLineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="date"
                    tickFormatter={(v: string) => dayjs(v).format('M/D')}
                    fontSize={11}
                    stroke="#999"
                  />
                  <YAxis fontSize={12} stroke="#999" />
                  <ReTooltip
                    labelFormatter={(label: string) => dayjs(label).format('YYYY年M月D日')}
                  />
                  {attrKeys.map((key, i) => (
                    <Line
                      key={key}
                      type="monotone"
                      dataKey={key}
                      stroke={attrColors[i]}
                      strokeWidth={2}
                      dot={false}
                      name={ATTR_LABELS[key]?.label || key}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </Card>
        </Col>
        <Col xs={24} lg={8}>
          <Card title="🔢 当前属性">
            <Table
              dataSource={attrKeys.map((key) => ({
                key,
                attr: ATTR_LABELS[key]?.label || key,
                color: ATTR_COLORS[attrColors[attrKeys.indexOf(key)]],
                value: attrData?.current?.[key] || 0,
              }))}
              columns={[
                { title: '属性', dataIndex: 'attr', key: 'attr' },
                { title: '数值', dataIndex: 'value', key: 'value' },
              ]}
              pagination={false}
              size="small"
              showHeader={false}
            />
            <div style={{ marginTop: 16, textAlign: 'center' }}>
              <Text type="secondary">总属性点</Text>
              <div style={{ fontSize: 32, fontWeight: 700, color: '#722ed1' }}>
                {attrData?.current?.total_points || 0}
              </div>
            </div>
          </Card>
        </Col>
      </Row>

      {/* 分类分布 */}
      <Card title="📊 分类分布" style={{ marginBottom: 24 }}>
        {pieData.length === 0 ? (
          <Empty description="暂无数据" />
        ) : (
          <Row>
            <Col xs={24} md={12}>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  >
                    {pieData.map((entry: any, i: number) => (
                      <Cell key={i} fill={entry.color} />
                    ))}
                  </Pie>
                  <ReTooltip formatter={(value: number, name: string) => [value, name]} />
                </PieChart>
              </ResponsiveContainer>
            </Col>
            <Col xs={24} md={12}>
              <Table
                dataSource={categoryData}
                columns={[
                  {
                    title: '分类',
                    dataIndex: 'category',
                    key: 'category',
                    render: (cat: string) => (
                      <Tag color={CATEGORY_COLORS[cat] || '#999'}>
                        {CATEGORY_LABELS[cat] || cat}
                      </Tag>
                    ),
                  },
                  { title: '任务数', dataIndex: 'total', key: 'total' },
                  { title: '完成', dataIndex: 'done', key: 'done' },
                  {
                    title: '完成率',
                    dataIndex: 'rate',
                    key: 'rate',
                    render: (rate: number) => (
                      <span style={{ color: rate >= 80 ? '#52c41a' : rate >= 50 ? '#faad14' : '#f5222d' }}>
                        {rate}%
                      </span>
                    ),
                  },
                  { title: '时长(分)', dataIndex: 'minutes', key: 'minutes' },
                ]}
                pagination={false}
                size="small"
              />
            </Col>
          </Row>
        )}
      </Card>
    </div>
  );
}

// 颜色映射辅助
const ATTR_COLORS: Record<string, string> = {
  '#f5222d': '#f5222d',
  '#eb2f96': '#eb2f96',
  '#52c41a': '#52c41a',
  '#1890ff': '#1890ff',
  '#fa8c16': '#fa8c16',
  '#722ed1': '#722ed1',
};
