// 登录弹窗：操作级登录入口。页面不做登录限制，需登录的操作（如发送消息）弹本窗就地登录，
// 登录成功后通过 onSuccess 继续原操作。
import { App as AntdApp, Button, Form, Input, Modal, Typography } from 'antd';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/hooks/use-auth';
import styles from './index.module.scss';

interface LoginFormValues {
  username: string;
  password: string;
}

/** 打开登录弹窗时的可选项 */
export interface LoginModalOptions {
  /** 弹窗顶部提示语（如「登录后可发送消息」「登录已过期，请重新登录」） */
  message?: string;
  /** 登录成功后继续的原操作 */
  onSuccess?: () => void;
}

interface LoginModalProps {
  open: boolean;
  options?: LoginModalOptions;
  onClose: () => void;
}

export function LoginModal({ open, options, onClose }: LoginModalProps) {
  const { login } = useAuth();
  const { message: notify } = AntdApp.useApp();
  const [form] = Form.useForm<LoginFormValues>();
  const [submitting, setSubmitting] = useState(false);

  const handleFinish = async (values: LoginFormValues) => {
    setSubmitting(true);
    try {
      await login(values);
      notify.success('登录成功');
      handleClose();
      options?.onSuccess?.();
    } catch {
      // 失败提示由 request 层统一弹出（后端返回「用户名或密码错误」），弹窗保持打开
    } finally {
      setSubmitting(false);
    }
  };

  // 所有关闭出口统一重置表单：destroyOnHidden 只销毁弹窗内 DOM，组件实例常驻，
  // Form store 不重置会带着旧值重开
  const handleClose = () => {
    form.resetFields();
    onClose();
  };

  return (
    <Modal
      title="登录"
      open={open}
      footer={null}
      onCancel={handleClose}
      destroyOnHidden
      width="var(--campus-modal-width-sm)"
      styles={{ header: { textAlign: 'center' } }}
    >
      {options?.message && (
        <Typography.Text type="warning" className={styles.hint}>
          {options.message}
        </Typography.Text>
      )}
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
      <div className={styles.registerRow}>
        没有账号？
        <Link to="/register" onClick={handleClose}>
          注册账号
        </Link>
      </div>
    </Modal>
  );
}
