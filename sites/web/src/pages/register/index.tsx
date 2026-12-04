// P09 注册页：用户名/昵称/密码/确认密码，成功后跳登录页并预填账号
import { App as AntdApp, Button, Form, Input } from 'antd';
import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { PasswordInput } from '@/components/password-input';
import { useAuth } from '@/hooks/use-auth';
import { AuthCardLayout } from '@/layouts/auth-card-layout';
import { register } from '@/services/auth';
import { isValidPassword } from '@/utils/password';

interface RegisterFormValues {
  username: string;
  nickname?: string;
  password: string;
  confirmPassword: string;
}

export function RegisterPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const [form] = Form.useForm<RegisterFormValues>();
  const [submitting, setSubmitting] = useState(false);

  // 已登录访问注册页时回首页
  if (user) {
    return <Navigate to="/" replace />;
  }

  const handleFinish = async (values: RegisterFormValues) => {
    setSubmitting(true);
    try {
      await register({
        username: values.username,
        nickname: values.nickname || undefined,
        password: values.password,
      });
      message.success('注册成功，请登录');
      // 认证页互切用 replace：历史栈只占一个槽位，「返回上一页」直接退出认证流程
      navigate(`/login?username=${encodeURIComponent(values.username)}`, { replace: true });
    } catch {
      // 失败提示由 request 层统一弹出
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardLayout
      title="注册"
      footer={
        // 认证页互切用 replace：历史栈只占一个槽位，「返回上一页」直接退出认证流程
        <Link to="/login" replace>
          已有账号，去登录
        </Link>
      }
    >
      <Form form={form} layout="vertical" onFinish={(values) => void handleFinish(values)}>
        <Form.Item
          name="username"
          label="用户名"
          rules={[
            { required: true, message: '请输入用户名' },
            { min: 3, max: 50, message: '3-50 个字符' },
          ]}
        >
          <Input placeholder="3-50 个字符，唯一" autoComplete="username" />
        </Form.Item>
        <Form.Item name="nickname" label="昵称">
          <Input placeholder="选填，未填时使用用户名" />
        </Form.Item>
        <Form.Item
          name="password"
          label="密码"
          rules={[
            { required: true, message: '请输入密码' },
            {
              validator: (_, value: string) =>
                !value || isValidPassword(value)
                  ? Promise.resolve()
                  : Promise.reject(new Error('8-64 位，需包含字母和数字')),
            },
          ]}
        >
          <PasswordInput showStrength placeholder="8-64 位，含字母和数字" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="确认密码"
          dependencies={['password']}
          rules={[
            { required: true, message: '请再次输入密码' },
            ({ getFieldValue }) => ({
              validator: (_, value: string) =>
                !value || value === getFieldValue('password')
                  ? Promise.resolve()
                  : Promise.reject(new Error('两次输入的密码不一致')),
            }),
          ]}
        >
          <Input.Password placeholder="请再次输入密码" autoComplete="new-password" />
        </Form.Item>
        <Button type="primary" htmlType="submit" size="large" block loading={submitting}>
          注册
        </Button>
      </Form>
    </AuthCardLayout>
  );
}
