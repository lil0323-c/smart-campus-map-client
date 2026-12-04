// 顶部导航栏：Logo + 主导航 + 登录态区（仅 AppLayout 使用，属布局内部件，不进 components）
import { App as AntdApp, Dropdown } from 'antd';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Avatar } from '@smart-campus-map/web-ui';
import { Icon } from '@smart-campus-map/web-icon';
import { ChangePasswordModal } from '@/components/change-password-modal';
import { useAuth } from '@/hooks/use-auth';
import { useLoginModal } from '@/hooks/use-login-modal';
import { isAdmin } from '@/utils/auth';
import styles from './index.module.scss';

export function NavBar() {
  const { user, logout } = useAuth();
  const { openLoginModal } = useLoginModal();
  const { message, modal } = AntdApp.useApp();
  const [pwdModalOpen, setPwdModalOpen] = useState(false);

  // 管理后台为独立站点，新标签页打开
  const openAdmin = () => {
    window.open(import.meta.env.VITE_ADMIN_URL, '_blank', 'noopener');
  };

  // 退出登录二次确认（onOk 返回 promise，确认按钮自动进入 loading 直到退出完成）
  const confirmLogout = () => {
    modal.confirm({
      title: '退出登录',
      content: '确定退出登录吗？',
      okText: '确定',
      cancelText: '取消',
      onOk: async () => {
        await logout();
        message.success('已退出登录');
      },
    });
  };

  return (
    <header className={styles.nav}>
      <Link to="/" className={styles.logo}>
        河中医智慧校园
      </Link>
      <nav className={styles.menu}>
        <NavLink to="/" end className={({ isActive }) => (isActive ? styles.active : styles.item)}>
          首页
        </NavLink>
        <NavLink to="/chat" className={({ isActive }) => (isActive ? styles.active : styles.item)}>
          AI 助手
        </NavLink>
      </nav>
      <div className={styles.actions}>
        {user ? (
          <Dropdown
            menu={{
              items: [
                ...(isAdmin(user) ? [{ key: 'admin', label: '管理后台', icon: <Icon name="admin" /> }] : []),
                { key: 'change-password', label: '修改密码', icon: <Icon name="unlock" /> },
                { key: 'logout', label: '退出登录', icon: <Icon name="logout" /> },
              ],
              onClick: ({ key }) => {
                if (key === 'admin') {
                  openAdmin();
                } else if (key === 'logout') {
                  confirmLogout();
                } else {
                  setPwdModalOpen(true);
                }
              },
            }}
          >
            <button type="button" className={styles.userBtn}>
              <Avatar src={user.avatarUrl || undefined}>{user.nickname.charAt(0)}</Avatar>
              <span>{user.nickname}</span>
            </button>
          </Dropdown>
        ) : (
          // 未登录态：antd Avatar 字符型（自动缩放适配圆形容器）
          <button type="button" className={styles.guestAvatar} aria-label="登录" onClick={() => openLoginModal()}>
            <Avatar className={styles.guestAvatarText}>未登录</Avatar>
          </button>
        )}
      </div>
      <ChangePasswordModal open={pwdModalOpen} onClose={() => setPwdModalOpen(false)} />
    </header>
  );
}
