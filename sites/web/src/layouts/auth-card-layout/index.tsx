// 认证页居中单卡布局：卡上方 Logo + Slogan，卡中间表单，卡下方切换链接（认证页不显示全局导航栏）
import { Typography } from 'antd';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import styles from './index.module.scss';

interface AuthCardLayoutProps {
  /** 卡片标题，如「登录」「注册」 */
  title: string;
  /** 表单主体 */
  children: ReactNode;
  /** 卡下方切换链接区 */
  footer: ReactNode;
}

export function AuthCardLayout({ title, children, footer }: AuthCardLayoutProps) {
  return (
    <div className={styles.page}>
      <div className={styles.brand}>
        <Link to="/" className={styles.logo}>
          河中医智慧校园
        </Link>
        <Typography.Text type="secondary">把校园的每一寸记忆，都留在地图上</Typography.Text>
      </div>
      <div className={styles.card}>
        <Typography.Title level={3} className={styles.title}>
          {title}
        </Typography.Title>
        {children}
      </div>
      <div className={styles.footer}>{footer}</div>
    </div>
  );
}
