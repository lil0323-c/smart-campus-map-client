// 占位首页：挂全局导航用，完整首页（Hero/精选记忆/热门地点/公告）随后续版本实现
import { Button, Typography } from 'antd';
import { Link } from 'react-router-dom';
import styles from './index.module.scss';

export function HomePage() {
  return (
    <div className={styles.hero}>
      <Typography.Title className={styles.title}>把校园的每一寸记忆，都留在地图上</Typography.Title>
      <Typography.Text type="secondary" className={styles.subtitle}>
        探索河中医地点 · 分享你的故事 · 问问 AI 助手
      </Typography.Text>
      <Link to="/chat">
        <Button type="primary" size="large">
          开始对话
        </Button>
      </Link>
    </div>
  );
}
