import { useState, useEffect } from 'react';
import { Card, Form, Input, Button, Typography, message, Modal, Space, Divider, Spin, Alert } from 'antd';
import { WechatOutlined, MailOutlined, LockOutlined, QrcodeOutlined, ScanOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import api from '../../api/client';
import { useAuthStore } from '../../stores/authStore';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [isRegister, setIsRegister] = useState(false);
  const [wechatModalOpen, setWechatModalOpen] = useState(false);
  const [wechatOpenid, setWechatOpenid] = useState('');
  const [wechatLoading, setWechatLoading] = useState(false);
  const [qrData, setQrData] = useState<{ qr_base64?: string; test_mode?: boolean; configured?: boolean; test_openid?: string } | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const navigate = useNavigate();
  const setAuth = useAuthStore((s) => s.setAuth);

  const onSubmit = async (values: any) => {
    setLoading(true);
    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const { data } = await api.post(endpoint, values);
      
      // 先保存到 localStorage，再更新 zustand store
      localStorage.setItem('token', data.access_token);
      localStorage.setItem('user', JSON.stringify(data.user));
      setAuth(data.user, data.access_token);
      
      console.log('✅ 登录成功:', data.user.username, 'token长度:', data.access_token.length);
      message.success(isRegister ? '注册成功！' : '登录成功！');
      
      // 使用 replace 防止后退到登录页
      navigate('/', { replace: true });
    } catch (err: any) {
      console.error('❌ 登录失败:', err.response?.status, err.response?.data);
      message.error(err.response?.data?.detail || '登录失败，请检查账号密码');
    } finally {
      setLoading(false);
    }
  };

  // 页面加载时检查是否有残留 token
  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      try {
        const user = JSON.parse(savedUser);
        setAuth(user, savedToken);
        navigate('/', { replace: true });
      } catch (e) {
        // token 无效，清除
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }, []);

  // 获取微信二维码
  const fetchQrCode = async () => {
    setQrLoading(true);
    try {
      const { data } = await api.get('/auth/wechat/qrcode');
      setQrData(data);
    } catch (err: any) {
      message.error('获取二维码失败');
    } finally {
      setQrLoading(false);
    }
  };

  // 打开微信登录弹窗
  const openWechatModal = () => {
    setWechatModalOpen(true);
    fetchQrCode();
  };

  // 模拟扫码登录（测试模式）
  const handleTestScanLogin = async () => {
    if (!qrData?.test_openid) return;
    setWechatLoading(true);
    try {
      const { data } = await api.post('/auth/wechat/scan-callback', null, {
        params: { code: qrData.test_openid },
      });
      setAuth(data.user, data.access_token);
      message.success('扫码登录成功！');
      setWechatModalOpen(false);
      navigate('/');
    } catch (err: any) {
      message.error(err.response?.data?.detail || '扫码登录失败');
    } finally {
      setWechatLoading(false);
    }
  };

  // 手动输入 OpenID 登录
  const handleWechatLogin = async () => {
    if (!wechatOpenid || wechatOpenid.trim().length < 8) {
      message.warning('请输入有效的微信 OpenID');
      return;
    }
    setWechatLoading(true);
    try {
      const { data } = await api.post('/auth/login', { wechat_openid: wechatOpenid.trim() });
      setAuth(data.user, data.access_token);
      message.success('微信登录成功！');
      setWechatModalOpen(false);
      navigate('/');
    } catch (err: any) {
      // 未注册，自动注册
      try {
        const { data } = await api.post('/auth/register', {
          username: `wx_${wechatOpenid.trim().slice(0, 8)}`,
          wechat_openid: wechatOpenid.trim(),
        });
        setAuth(data.user, data.access_token);
        message.success('微信注册成功！');
        setWechatModalOpen(false);
        navigate('/');
      } catch (regErr: any) {
        message.error(regErr.response?.data?.detail || '微信登录失败');
      }
    } finally {
      setWechatLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    }}>
      <Card style={{ width: 420, borderRadius: 12 }}>
        <Typography.Title level={3} style={{ textAlign: 'center', marginBottom: 8 }}>
          ⏰ 时间管理APP
        </Typography.Title>
        <Typography.Text type="secondary" style={{ display: 'block', textAlign: 'center', marginBottom: 24 }}>
          设定目标 · AI 规划 · 游戏化成长
        </Typography.Text>

        <Form onFinish={onSubmit} layout="vertical">
          {isRegister && (
            <Form.Item name="username" label="用户名">
              <Input prefix={<MailOutlined />} placeholder="请输入用户名" />
            </Form.Item>
          )}
          <Form.Item name="email" label="邮箱" rules={[{ required: true, message: '请输入邮箱' }]}>
            <Input prefix={<MailOutlined />} placeholder="请输入邮箱" />
          </Form.Item>
          <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
          </Form.Item>
          <Form.Item>
            <Button type="primary" htmlType="submit" loading={loading} block size="large">
              {isRegister ? '📝 注册' : '🔑 登录'}
            </Button>
          </Form.Item>
        </Form>

        <Divider plain style={{ fontSize: 12, color: '#999' }}>或</Divider>

        <Button
          block
          size="large"
          icon={<QrcodeOutlined />}
          style={{
            background: '#07C160',
            borderColor: '#07C160',
            color: '#fff',
            marginBottom: 12,
          }}
          onClick={openWechatModal}
        >
          微信扫码登录
        </Button>

        <div style={{ textAlign: 'center' }}>
          <Button type="link" onClick={() => setIsRegister(!isRegister)}>
            {isRegister ? '已有账号？去登录' : '没有账号？去注册'}
          </Button>
        </div>
      </Card>

      {/* 微信扫码登录弹窗 */}
      <Modal
        title={<span><WechatOutlined style={{ color: '#07C160' }} /> 微信登录</span>}
        open={wechatModalOpen}
        onCancel={() => setWechatModalOpen(false)}
        footer={null}
        width={420}
      >
        <div style={{ textAlign: 'center', padding: '16px 0' }}>
          {/* 二维码区域 */}
          <div style={{ marginBottom: 16 }}>
            {qrLoading ? (
              <div style={{ padding: 40 }}>
                <Spin size="large" />
                <div style={{ marginTop: 8, color: '#999' }}>加载二维码...</div>
              </div>
            ) : qrData?.qr_base64 ? (
              <div>
                <img
                  src={`data:image/png;base64,${qrData.qr_base64}`}
                  alt="微信登录二维码"
                  style={{ width: 220, height: 220, borderRadius: 8, border: '1px solid #eee' }}
                />
                {qrData.test_mode ? (
                  <div style={{ marginTop: 8 }}>
                    <Alert
                      type="info"
                      showIcon
                      message="测试模式"
                      description="未配置微信凭证，显示为测试二维码"
                      style={{ textAlign: 'left', marginBottom: 8 }}
                    />
                    <Button
                      type="primary"
                      icon={<ScanOutlined />}
                      onClick={handleTestScanLogin}
                      loading={wechatLoading}
                      style={{ background: '#07C160', borderColor: '#07C160' }}
                    >
                      模拟扫码登录
                    </Button>
                  </div>
                ) : (
                  <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8, fontSize: 12 }}>
                    请使用微信扫描二维码登录
                  </Typography.Text>
                )}
              </div>
            ) : (
              <div style={{ padding: 20 }}>
                <QrcodeOutlined style={{ fontSize: 64, color: '#07C160' }} />
                <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
                  加载二维码失败
                </Typography.Text>
                <Button size="small" onClick={fetchQrCode} style={{ marginTop: 8 }}>
                  重新加载
                </Button>
              </div>
            )}
          </div>

          <Divider plain style={{ fontSize: 12, color: '#ccc' }}>或手动输入 OpenID</Divider>

          <Space.Compact style={{ width: '100%', marginBottom: 16 }}>
            <Input
              prefix={<WechatOutlined style={{ color: '#07C160' }} />}
              placeholder="输入微信 OpenID"
              value={wechatOpenid}
              onChange={(e) => setWechatOpenid(e.target.value)}
              onPressEnter={handleWechatLogin}
              size="large"
            />
          </Space.Compact>

          <Button
            type="primary"
            size="large"
            block
            icon={<WechatOutlined />}
            loading={wechatLoading}
            onClick={handleWechatLogin}
            style={{ background: '#07C160', borderColor: '#07C160' }}
          >
            微信登录
          </Button>

          <Divider />
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            💡 在微信中回复 <Typography.Text code>我的OpenID</Typography.Text> 获取你的 OpenID
          </Typography.Text>
        </div>
      </Modal>
    </div>
  );
}
