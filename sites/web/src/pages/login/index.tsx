// P08 登录页：用户名 + 密码，成功后回跳登录前所在页或首页；已登录访问时回首页
import { Button, Form, Input } from 'antd';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import { AuthCardLayout } from '@/layouts/auth-card-layout';

interface LoginFormValues {
  username: string;
  password: string;
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form] = Form.useForm<LoginFormValues>();
  const [submitting, setSubmitting] = useState(false);

  // 注册成功跳转预填用户名
  useEffect(() => {
    const username = searchParams.get('username');
    if (username) {
      form.setFieldValue('username', username);
    }
  }, [form, searchParams]);

  // 已登录访问登录页时回首页
  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleFinish = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      await login(values);
      const from = searchParams.get('from');
      navigate(from ? decodeURIComponent(from) : '/', { replace: true });
    } catch {
      // 失败提示由 request 层统一弹出（后端返回「用户名或密码错误」）
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      title="登录"
      footer={
        // 认证页互切用 replace：历史栈只占一个槽位，「返回上一页」直接退出认证流程
        <Link to="/register" replace>
          注册账号
        </Link>
      }
    >
      <Form form={form} layout="vertical" onFinish={(values) => void handleFinish(values)}>
        <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
          <Input placeholder="请输入用户名" autoComplete="username" />
        </Form.Item>
        <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
          <Input.Password placeholder="请输入密码" autoComplete="current-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
          登录
        </Button>
      </Form>
    </AuthCardLayout>
  );
}
