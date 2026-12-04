// 修改密码弹窗（导航栏头像下拉触发）。成功：Toast 提示 + 清登录态并弹登录弹窗重新登录；失败：弹窗保持打开便于重试。
import { App as AntdApp, Form, Input, Modal } from 'antd';
import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import { useLoginModal } from '@/hooks/use-login-modal';
import { isValidPassword } from '@/utils/password';
import { PasswordInput } from '@/components/password-input';

interface ChangePasswordModalProps {
  open: boolean;
  onClose: () => void;
}

interface ChangePasswordFormValues {
  oldPassword: string;
  newPassword: string;
  confirmPassword: string;
}

export function ChangePasswordModal({ open, onClose }: ChangePasswordModalProps) {
  const { changePassword } = useAuth();
  const { openLoginModal } = useLoginModal();
  const { message, modal } = AntdApp.useApp();
  const [form] = Form.useForm<ChangePasswordFormValues>();
  const [submitting, setSubmitting] = useState(false);

  const submit = async (values: ChangePasswordFormValues) => {
    setSubmitting(true);
    try {
      await changePassword({ oldPassword: values.oldPassword, newPassword: values.newPassword });
      message.success('密码已修改，请重新登录');
      handleClose();
      openLoginModal({ message: '密码已修改，请重新登录' });
    } catch {
      // 失败提示由 request 层统一弹出，弹窗保持打开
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

  // 先校验表单，通过后才弹二次确认（明确告知修改成功后清空登录态的后果）；
  // 确认按钮随提交自动进入 loading，直到接口返回
  const handleOk = async () => {
    try {
      const values = await form.validateFields();
      modal.confirm({
        title: '确认修改密码',
        content: '修改成功后将退出登录，需要使用新密码重新登录。确定修改吗？',
        okText: '确定修改',
        cancelText: '取消',
        onOk: () => submit(values),
      });
    } catch {
      // 校验未通过：错误提示已标注在表单项上，不弹确认框
    }
  };

  return (
    <Modal
      title="修改密码"
      open={open}
      okText="确认修改"
      cancelText="取消"
      confirmLoading={submitting}
      destroyOnHidden
      width="var(--campus-modal-width-sm)"
      styles={{ header: { textAlign: 'center' } }}
      onOk={handleOk}
      onCancel={handleClose}
    >
      <Form form={form} layout="vertical">
        <Form.Item name="oldPassword" label="旧密码" rules={[{ required: true, message: '请输入旧密码' }]}>
          <Input.Password placeholder="请输入旧密码" autoComplete="current-password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="新密码"
          rules={[
            { required: true, message: '请输入新密码' },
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
          label="确认新密码"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: '请再次输入新密码' },
            ({ getFieldValue }) => ({
              validator: (_, value: string) =>
                !value || value === getFieldValue('newPassword')
                  ? Promise.resolve()
                  : Promise.reject(new Error('两次输入的密码不一致')),
            }),
          ]}
        >
          <Input.Password placeholder="请再次输入新密码" autoComplete="new-password" />
        </Form.Item>
      </Form>
    </Modal>
  );
}
