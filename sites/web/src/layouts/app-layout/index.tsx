// 应用骨架布局：吸顶导航栏 + 内容区（非认证页共用；认证页走 AuthCardLayout，无导航栏）
import { Outlet } from 'react-router-dom';
import { NavBar } from './nav-bar';
import styles from './index.module.scss';

export function AppLayout() {
  return (
    <div className={styles.layout}>
      <NavBar />
      <main className={styles.content}>
        <Outlet />
      </main>
    </div>
  );
}
