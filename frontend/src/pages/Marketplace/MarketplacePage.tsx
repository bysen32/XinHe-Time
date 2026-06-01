import { useState, useEffect, useCallback } from 'react';
import {
  Row, Col, Card, Input, Select, Button, Tag, Rate, Space, Typography,
  Modal, Form, Input as AntInput, message, Spin, Empty, Divider,
  Statistic, List, Avatar, Pagination, Tooltip, Badge, Result,
} from 'antd';
import {
  SearchOutlined, ShareAltOutlined, CopyOutlined,
  StarOutlined, FireOutlined, ClockCircleOutlined,
  TeamOutlined, PlusOutlined, DeleteOutlined,
  EyeOutlined, UserOutlined, TagsOutlined,
} from '@ant-design/icons';
import api from '../../api/client';
import { useAuthStore } from '../../stores/authStore';
import dayjs from 'dayjs';

const { Title, Text, Paragraph } = Typography;
const { TextArea } = AntInput;

// ==================== 类型定义 ====================

interface SharedPlan {
  id: string;
  user_id: string;
  username: string;
  avatar?: string;
  title: string;
  description?: string;
  category?: string;
  intensity?: string;
  tags: string[];
  likes_count: number;
  rating_avg: number;
  rating_count: number;
  copies_count: number;
  created_at?: string;
  week_template?: any;
  expected_rewards?: any;
}

interface PlanDetail extends SharedPlan {
  reviews: ReviewItem[];
  is_owner: boolean;
}

interface ReviewItem {
  id: string;
  username: string;
  avatar?: string;
  rating: number;
  comment?: string;
  created_at: string;
}

interface FilterOption {
  value: string;
  label: string;
}

// ==================== 辅助函数 ====================

const CATEGORY_MAP: Record<string, { label: string; color: string }> = {
  fitness: { label: '健身', color: '#52c41a' },
  study: { label: '学习', color: '#1890ff' },
  work: { label: '工作', color: '#722ed1' },
  creation: { label: '创作', color: '#eb2f96' },
  reading: { label: '阅读', color: '#fa8c16' },
};

const INTENSITY_MAP: Record<string, { label: string; color: string }> = {
  easy: { label: '轻松', color: '#52c41a' },
  medium: { label: '适中', color: '#faad14' },
  hard: { label: '硬核', color: '#f5222d' },
};

const SORT_OPTIONS = [
  { value: 'latest', label: '最新发布', icon: <ClockCircleOutlined /> },
  { value: 'popular', label: '最热门', icon: <FireOutlined /> },
  { value: 'top_rated', label: '评分最高', icon: <StarOutlined /> },
];

const formatDate = (d?: string) => d ? dayjs(d).format('YYYY-MM-DD') : '';

export default function MarketplacePage() {
  // ==================== 状态 ====================
  const user = useAuthStore((s) => s.user);

  // 列表
  const [plans, setPlans] = useState<SharedPlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  // 筛选
  const [keyword, setKeyword] = useState('');
  const [category, setCategory] = useState<string | undefined>();
  const [intensity, setIntensity] = useState<string | undefined>();
  const [sort, setSort] = useState('latest');

  // 模态框
  const [detailPlan, setDetailPlan] = useState<PlanDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const [shareOpen, setShareOpen] = useState(false);
  const [shareLoading, setShareLoading] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewPlanId, setReviewPlanId] = useState<string>('');

  // 分享表单
  const [shareForm] = Form.useForm();
  const [reviewForm] = Form.useForm();

  // 用户的目标列表（用于分享选择）
  const [userGoals, setUserGoals] = useState<any[]>([]);

  // ==================== 加载数据 ====================

  const loadPlans = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { page, page_size: pageSize, sort };
      if (keyword) params.keyword = keyword;
      if (category) params.category = category;
      if (intensity) params.intensity = intensity;

      const res = await api.get('/market/plans', { params });
      setPlans(res.data.items || []);
      setTotal(res.data.total || 0);
    } catch (err: any) {
      message.error('加载模板列表失败');
    } finally {
      setLoading(false);
    }
  }, [page, keyword, category, intensity, sort]);

  useEffect(() => {
    loadPlans();
  }, [loadPlans]);

  // ==================== 查看详情 ====================

  const openDetail = async (planId: string) => {
    setDetailLoading(true);
    setDetailOpen(true);
    try {
      const res = await api.get(`/market/plans/${planId}`);
      setDetailPlan(res.data);
    } catch (err: any) {
      message.error('加载详情失败');
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  // ==================== 复制计划 ====================

  const handleCopy = async (planId: string) => {
    try {
      const res = await api.post(`/market/plans/${planId}/copy`);
      message.success(`已复制到你的目标：「${res.data.title}」`);
      setDetailOpen(false);
      loadPlans();
    } catch (err: any) {
      message.error(err.response?.data?.detail || '复制失败');
    }
  };

  // ==================== 评价 ====================

  const handleReview = async () => {
    try {
      const values = await reviewForm.validateFields();
      await api.post(`/market/plans/${reviewPlanId}/review`, {
        rating: values.rating,
        comment: values.comment || null,
      });
      message.success('评价成功');
      setReviewOpen(false);
      reviewForm.resetFields();
      if (detailOpen && detailPlan) {
        openDetail(detailPlan.id);
      }
      loadPlans();
    } catch (err: any) {
      message.error(err.response?.data?.detail || '评价失败');
    }
  };

  // ==================== 点赞 ====================

  const handleLike = async (planId: string) => {
    try {
      const res = await api.post(`/market/plans/${planId}/like`);
      loadPlans();
    } catch (err: any) {
      // 静默失败
    }
  };

  // ==================== 分享计划 ====================

  const openShareModal = async () => {
    try {
      const res = await api.get('/goals');
      setUserGoals(res.data || []);
      shareForm.resetFields();
      setShareOpen(true);
    } catch (err: any) {
      message.error('加载目标列表失败');
    }
  };

  const handleShare = async () => {
    try {
      const values = await shareForm.validateFields();
      setShareLoading(true);
      await api.post('/market/plans', values);
      message.success('共享成功！你的模板已发布到市场');
      setShareOpen(false);
      loadPlans();
    } catch (err: any) {
      message.error(err.response?.data?.detail || '共享失败');
    } finally {
      setShareLoading(false);
    }
  };

  // ==================== 取消共享 ====================

  const handleUnshare = async (planId: string) => {
    Modal.confirm({
      title: '确认取消共享？',
      content: '取消后该模板将从市场下架',
      onOk: async () => {
        try {
          await api.delete(`/market/plans/${planId}`);
          message.success('已取消共享');
          setDetailOpen(false);
          loadPlans();
        } catch (err: any) {
          message.error('取消共享失败');
        }
      },
    });
  };

  // ==================== 搜索处理 ====================

  const handleSearch = () => {
    setPage(1);
    loadPlans();
  };

  // ==================== 渲染卡片 ====================

  const renderPlanCard = (plan: SharedPlan) => {
    const cat = CATEGORY_MAP[plan.category || ''] || { label: plan.category || '其他', color: '#999' };
    const inten = INTENSITY_MAP[plan.intensity || ''] || { label: plan.intensity || '未知', color: '#999' };

    return (
      <Col xs={24} sm={12} lg={8} xl={6} key={plan.id}>
        <Badge.Ribbon
          text={inten.label}
          color={inten.color}
          style={{ display: plan.intensity ? 'block' : 'none' }}
        >
          <Card
            hoverable
            style={{ borderRadius: 12, overflow: 'hidden', height: '100%' }}
            onClick={() => openDetail(plan.id)}
            actions={[
              <Tooltip title="评分" key="rating">
                <span>
                  <StarOutlined /> {plan.rating_avg.toFixed(1)}
                </span>
              </Tooltip>,
              <Tooltip title="复制次数" key="copies">
                <span>
                  <CopyOutlined /> {plan.copies_count}
                </span>
              </Tooltip>,
              <Tooltip title="点赞" key="like" onClick={(e) => { e.stopPropagation(); handleLike(plan.id); }}>
                <span>
                  <FireOutlined /> {plan.likes_count}
                </span>
              </Tooltip>,
            ]}
          >
            <Space orientation="vertical" size={8} style={{ width: '100%' }}>
              <Space>
                <Tag color={cat.color}>{cat.label}</Tag>
                {plan.tags?.slice(0, 2).map((t) => (
                  <Tag key={t}>{t}</Tag>
                ))}
              </Space>

              <Title level={5} style={{ margin: 0 }} ellipsis={{ rows: 1 }}>
                {plan.title}
              </Title>

              <Text
                type="secondary"
                style={{
                  fontSize: 12,
                  display: '-webkit-box',
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                }}
              >
                {plan.description || '暂无描述'}
              </Text>

              <Space style={{ marginTop: 8, fontSize: 12, color: '#999' }}>
                <UserOutlined /> {plan.username}
                <ClockCircleOutlined /> {formatDate(plan.created_at)}
              </Space>
            </Space>
          </Card>
        </Badge.Ribbon>
      </Col>
    );
  };

  // ==================== 渲染详情弹窗 ====================

  const renderDetailModal = () => (
    <Modal
      title={null}
      open={detailOpen}
      onCancel={() => setDetailOpen(false)}
      width={720}
      footer={null}
      style={{ top: 20 }}
    >
      {detailLoading ? (
        <div style={{ textAlign: 'center', padding: 60 }}><Spin size="large" /></div>
      ) : detailPlan ? (
        <div>
          {/* 头部 */}
          <div style={{ marginBottom: 24 }}>
            <Space style={{ marginBottom: 8 }}>
              <Tag color={CATEGORY_MAP[detailPlan.category || '']?.color || '#999'}>
                {CATEGORY_MAP[detailPlan.category || '']?.label || detailPlan.category}
              </Tag>
              <Tag color={INTENSITY_MAP[detailPlan.intensity || '']?.color || '#999'}>
                {INTENSITY_MAP[detailPlan.intensity || '']?.label || detailPlan.intensity}
              </Tag>
            </Space>
            <Title level={4} style={{ margin: '8px 0' }}>{detailPlan.title}</Title>
            <Space style={{ marginBottom: 8 }}>
              <Avatar icon={<UserOutlined />} src={detailPlan.avatar} size={24} />
              <Text type="secondary">{detailPlan.username}</Text>
              <Text type="secondary">· {formatDate(detailPlan.created_at)}</Text>
            </Space>
            <Paragraph type="secondary">{detailPlan.description || '暂无描述'}</Paragraph>

            {/* 标签 */}
            {detailPlan.tags?.length > 0 && (
              <Space style={{ marginBottom: 12 }}>
                {detailPlan.tags.map((t) => <Tag key={t} icon={<TagsOutlined />}>{t}</Tag>)}
              </Space>
            )}
          </div>

          {/* 统计 */}
          <Row gutter={16} style={{ marginBottom: 24 }}>
            <Col span={6}>
              <Card size="small">
                <Statistic title="评分" value={detailPlan.rating_avg} precision={1} prefix={<StarOutlined />} suffix={`/5`} />
              </Card>
            </Col>
            <Col span={6}>
              <Card size="small">
                <Statistic title="评价数" value={detailPlan.rating_count} prefix={<TeamOutlined />} />
              </Card>
            </Col>
            <Col span={6}>
              <Card size="small">
                <Statistic title="复制" value={detailPlan.copies_count} prefix={<CopyOutlined />} />
              </Card>
            </Col>
            <Col span={6}>
              <Card size="small">
                <Statistic title="点赞" value={detailPlan.likes_count} prefix={<FireOutlined />} />
              </Card>
            </Col>
          </Row>

          {/* 周模板预览 */}
          {detailPlan.week_template && (
            <div style={{ marginBottom: 24 }}>
              <Title level={5}>📋 模板内容预览</Title>
              <Card size="small" style={{ background: '#fafafa' }}>
                <Space orientation="vertical" style={{ width: '100%' }}>
                  <Text><strong>目标：</strong>{detailPlan.week_template.goal_title}</Text>
                  <Text><strong>工作天数：</strong>[{detailPlan.week_template.working_days?.join(', ')}]</Text>
                  <Divider style={{ margin: '8px 0' }} />
                  <Text strong>任务清单：</Text>
                  {(detailPlan.week_template.tasks || []).map((t: any, i: number) => (
                    <div key={i} style={{ padding: '4px 0', borderBottom: i < (detailPlan.week_template.tasks || []).length - 1 ? '1px solid #f0f0f0' : 'none' }}>
                      <Space>
                        <Text>{t.title}</Text>
                        {t.duration_min && <Text type="secondary">⏱ {t.duration_min}分钟</Text>}
                      </Space>
                      {t.description && <Text type="secondary" style={{ display: 'block', fontSize: 12 }}>{t.description}</Text>}
                    </div>
                  ))}
                </Space>
              </Card>
            </div>
          )}

          {/* 操作按钮 */}
          <Space style={{ marginBottom: 24 }}>
            {!detailPlan.is_owner ? (
              <>
                <Button type="primary" icon={<CopyOutlined />} onClick={() => handleCopy(detailPlan.id)}>
                  复制此模板
                </Button>
                <Button
                  icon={<StarOutlined />}
                  onClick={() => {
                    setReviewPlanId(detailPlan.id);
                    reviewForm.setFieldsValue({ rating: 5, comment: '' });
                    setReviewOpen(true);
                  }}
                >
                  评价
                </Button>
              </>
            ) : (
              <Button danger icon={<DeleteOutlined />} onClick={() => handleUnshare(detailPlan.id)}>
                取消共享
              </Button>
            )}
          </Space>

          <Divider />

          {/* 评价列表 */}
          <Title level={5}>💬 用户评价 ({detailPlan.reviews?.length || 0})</Title>
          {detailPlan.reviews?.length === 0 ? (
            <Text type="secondary">暂无评价，快来第一个评价吧</Text>
          ) : (
            <List
              dataSource={detailPlan.reviews || []}
              renderItem={(review: ReviewItem) => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<Avatar icon={<UserOutlined />} src={review.avatar} />}
                    title={
                      <Space>
                        <Text strong>{review.username}</Text>
                        <Rate disabled value={review.rating} style={{ fontSize: 14 }} />
                      </Space>
                    }
                    description={
                      <div>
                        <Text>{review.comment || '（无评论）'}</Text>
                        <div><Text type="secondary" style={{ fontSize: 12 }}>{formatDate(review.created_at)}</Text></div>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          )}
        </div>
      ) : null}
    </Modal>
  );

  // ==================== 渲染 ====================

  return (
    <div>
      {/* 页面标题 */}
      <Row justify="space-between" align="middle" style={{ marginBottom: 24 }}>
        <Col>
          <Title level={3} style={{ margin: 0 }}>
            🏪 模板市场
          </Title>
          <Text type="secondary">发现和分享高效时间管理模板</Text>
        </Col>
        <Col>
          <Button type="primary" icon={<ShareAltOutlined />} onClick={openShareModal} size="large">
            共享我的计划
          </Button>
        </Col>
      </Row>

      {/* 搜索栏 */}
      <Card style={{ marginBottom: 24, borderRadius: 12 }} styles={{ body: { padding: '16px 24px' } }}>
        <Row gutter={[16, 12]} align="middle">
          <Col xs={24} md={8}>
            <Input
              placeholder="搜索模板名称或描述..."
              prefix={<SearchOutlined />}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              onPressEnter={handleSearch}
              allowClear
            />
          </Col>
          <Col xs={12} md={4}>
            <Select
              placeholder="全部分类"
              value={category}
              onChange={(v) => { setCategory(v); setPage(1); }}
              allowClear
              style={{ width: '100%' }}
              options={[
                { value: 'fitness', label: '🏋️ 健身' },
                { value: 'study', label: '📖 学习' },
                { value: 'work', label: '💼 工作' },
                { value: 'creation', label: '🎨 创作' },
                { value: 'reading', label: '📚 阅读' },
              ]}
            />
          </Col>
          <Col xs={12} md={4}>
            <Select
              placeholder="全部难度"
              value={intensity}
              onChange={(v) => { setIntensity(v); setPage(1); }}
              allowClear
              style={{ width: '100%' }}
              options={[
                { value: 'easy', label: '🌱 轻松' },
                { value: 'medium', label: '🔥 适中' },
                { value: 'hard', label: '💪 硬核' },
              ]}
            />
          </Col>
          <Col xs={12} md={4}>
            <Select
              value={sort}
              onChange={(v) => { setSort(v); setPage(1); }}
              style={{ width: '100%' }}
              options={SORT_OPTIONS.map((s) => ({ value: s.value, label: s.label }))}
            />
          </Col>
          <Col xs={12} md={4}>
            <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch} block>
              搜索
            </Button>
          </Col>
        </Row>
      </Card>

      {/* 结果统计 */}
      <Row justify="space-between" style={{ marginBottom: 16 }}>
        <Text type="secondary">
          {loading ? '搜索中...' : `共找到 ${total} 个模板`}
        </Text>
        <Space>
          {SORT_OPTIONS.map((s) => (
            <Button
              key={s.value}
              type={sort === s.value ? 'primary' : 'text'}
              size="small"
              icon={s.icon}
              onClick={() => { setSort(s.value); setPage(1); }}
            >
              {s.label}
            </Button>
          ))}
        </Space>
      </Row>

      {/* 模板列表 */}
      <Spin spinning={loading}>
        {plans.length === 0 ? (
          <Empty
            description="暂无模板，去共享你的第一个计划吧！"
            style={{ padding: 60 }}
          >
            <Button type="primary" icon={<ShareAltOutlined />} onClick={openShareModal}>
              共享我的计划
            </Button>
          </Empty>
        ) : (
          <>
            <Row gutter={[16, 16]}>
              {plans.map(renderPlanCard)}
            </Row>

            {/* 分页 */}
            <Row justify="center" style={{ marginTop: 24 }}>
              <Pagination
                current={page}
                total={total}
                pageSize={pageSize}
                onChange={(p) => setPage(p)}
                showSizeChanger={false}
                showTotal={(t) => `共 ${t} 个模板`}
              />
            </Row>
          </>
        )}
      </Spin>

      {/* 详情弹窗 */}
      {renderDetailModal()}

      {/* 共享弹窗 */}
      <Modal
        title="📤 共享我的计划到模板市场"
        open={shareOpen}
        onCancel={() => setShareOpen(false)}
        onOk={handleShare}
        confirmLoading={shareLoading}
        okText="发布模板"
        cancelText="取消"
        width={560}
      >
        <Form form={shareForm} layout="vertical">
          <Form.Item
            name="goal_id"
            label="选择要共享的目标"
            rules={[{ required: true, message: '请选择一个目标' }]}
          >
            <Select
              placeholder="选择一个已创建的目标"
              options={(userGoals || []).map((g: any) => ({
                value: g.id,
                label: `${g.title} (${CATEGORY_MAP[g.category]?.label || g.category})`,
              }))}
            />
          </Form.Item>

          <Form.Item
            name="title"
            label="模板标题（选填，默认使用目标名称）"
          >
            <AntInput placeholder="保持默认或自定义标题" />
          </Form.Item>

          <Form.Item
            name="description"
            label="模板描述（选填）"
          >
            <TextArea rows={3} placeholder="介绍一下这个模板适合什么人、有什么特色..." />
          </Form.Item>

          <Form.Item
            name="tags"
            label="标签（选填）"
          >
            <Select
              mode="tags"
              placeholder="输入标签后回车添加"
              tokenSeparators={[',']}
              options={[
                { value: '新手友好', label: '新手友好' },
                { value: '效率', label: '效率' },
                { value: '习惯养成', label: '习惯养成' },
                { value: '备考', label: '备考' },
                { value: '减肥', label: '减肥' },
                { value: '工作流', label: '工作流' },
              ]}
            />
          </Form.Item>
        </Form>
      </Modal>

      {/* 评价弹窗 */}
      <Modal
        title="⭐ 评价此模板"
        open={reviewOpen}
        onCancel={() => setReviewOpen(false)}
        onOk={handleReview}
        okText="提交评价"
        cancelText="取消"
      >
        <Form form={reviewForm} layout="vertical">
          <Form.Item
            name="rating"
            label="评分"
            rules={[{ required: true, message: '请选择评分' }]}
          >
            <Rate />
          </Form.Item>
          <Form.Item name="comment" label="评论（选填）">
            <TextArea rows={3} placeholder="分享你对这个模板的使用体验..." />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
}
