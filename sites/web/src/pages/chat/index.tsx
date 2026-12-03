// 占位 AI 对话页：游客可正常浏览，发送消息等需登录的操作触发登录弹窗；页面本体随后续模块实现
import { Button, Typography } from 'antd';
import { useAuth } from '../../hooks/use-auth';
import { useLoginModal } from '../../hooks/use-login-modal';
import styles from './index.module.scss';

export function ChatPage() {
  const { user } = useAuth();
  const { openLoginModal } = useLoginModal();

  return (
    <div className={styles.page}>
      <Typography.Title level={2}>AI 对话</Typography.Title>
      <Typography.Text type="secondary">页面建设中</Typography.Text>
      {!user && (
        <div>
          <Typography.Text type="secondary">登录后可发送消息，</Typography.Text>
          <Button type="link" onClick={() => openLoginModal({ message: '登录后可发送消息' })}>
            去登录
          </Button>
        </div>
      )}
    </div>
  );
}
