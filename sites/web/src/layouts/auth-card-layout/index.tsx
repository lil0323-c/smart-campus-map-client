// 认证页居中单卡布局：卡上方 Logo + Slogan，卡内表单 + 切换链接 + 「返回上一页」（认证页不显示全局导航栏）
import { Tooltip, Typography } from 'antd';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import styles from './index.module.scss';

interface AuthCardLayoutProps {
  /** 卡片标题，如「登录」「注册」 */
  title: string;
  /** 表单主体 */
  children: ReactNode;
  /** 卡内主按钮下方的切换链接区 */
  footer: ReactNode;
}

export function AuthCardLayout({ title, children, footer }: AuthCardLayoutProps) {
  const navigate = useNavigate();

  // 返回：回上一页；浏览器无历史（直接打开 URL）时回退到首页
  const handleBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.brand}>
        <Tooltip title="回到首页">
          <Link to="/" className={styles.logo}>
            河中医智慧校园
          </Link>
        </Tooltip>
        <Typography.Text type="secondary">把校园的每一寸记忆，都留在地图上</Typography.Text>
      </div>
      <div className={styles.card}>
        <Typography.Title level={3} className={styles.title}>
          {title}
        </Typography.Title>
        {children}
        <div className={styles.footer}>{footer}</div>
        <button type="button" className={styles.back} onClick={handleBack}>
          返回上一页
        </button>
      </div>
    </div>
  );
}
