// 顶部导航栏：Logo + 主导航 + 登录态区（仅 AppLayout 使用，属布局内部件，不进 components）
import { Avatar, Dropdown } from 'antd';
import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ChangePasswordModal } from '../../components/change-password-modal';
import { useAuth } from '../../hooks/use-auth';
import { useLoginModal } from '../../hooks/use-login-modal';
import styles from './index.module.scss';

export function NavBar() {
  const { user, logout } = useAuth();
  const { openLoginModal } = useLoginModal();
  const [pwdModalOpen, setPwdModalOpen] = useState(false);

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
                { key: 'change-password', label: '修改密码' },
                { key: 'logout', label: '退出登录' },
              ],
              onClick: ({ key }) => {
                if (key === 'logout') {
                  void logout();
                } else {
                  setPwdModalOpen(true);
                }
              },
            }}
          >
            <button type="button" className={styles.userBtn}>
              <Avatar size={32} src={user.avatarUrl || undefined}>
                {user.nickname.charAt(0)}
              </Avatar>
              <span>{user.nickname}</span>
            </button>
          </Dropdown>
        ) : (
          // 未登录态：antd Avatar 字符型（自动缩放适配圆形容器）
          <button type="button" className={styles.guestAvatar} aria-label="登录" onClick={() => openLoginModal()}>
            <Avatar size={32} className={styles.guestAvatarText}>
              未登录
            </Avatar>
          </button>
        )}
      </div>
      <ChangePasswordModal open={pwdModalOpen} onClose={() => setPwdModalOpen(false)} />
    </header>
  );
}
