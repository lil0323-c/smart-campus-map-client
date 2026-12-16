// 会话历史侧栏（仅登录用户渲染）：新对话入口 + 会话列表（标题 + 相对时间，按最近活跃倒序），
// 当前会话高亮，点击加载完整历史；流式期间禁止切换（避免打断进行中的回答）
import { Button } from 'antd';
import type { AiSession } from '@/types/ai';
import styles from './index.module.scss';

/** 相对时间：1 分钟内「刚刚」，其后分钟/小时/天，满 7 天显示 YYYY-MM-DD */
function relativeTime(iso: string): string {
  const date = new Date(iso);
  const diffMinutes = Math.floor((Date.now() - date.getTime()) / 60000);
  if (diffMinutes < 1) {
    return '刚刚';
  }
  if (diffMinutes < 60) {
    return `${diffMinutes} 分钟前`;
  }
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} 小时前`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return `${diffDays} 天前`;
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface SessionSidebarProps {
  sessions: AiSession[];
  /** 当前会话 ID（新对话尚未落库时为 undefined） */
  activeId?: string;
  /** 流式期间禁止切换/新建 */
  disabled?: boolean;
  onSelect: (session: AiSession) => void;
  onCreate: () => void;
}

export function SessionSidebar({ sessions, activeId, disabled, onSelect, onCreate }: SessionSidebarProps) {
  return (
    <aside className={styles.sidebar}>
      <Button type="primary" block disabled={disabled} onClick={onCreate}>
        + 新对话
      </Button>
      {sessions.length === 0 ? (
        <p className={styles.sidebarEmpty}>暂无历史对话</p>
      ) : (
        <ul className={styles.sessionList}>
          {sessions.map((session) => (
            <li key={session.id}>
              <button
                type="button"
                className={`${styles.sessionItem} ${session.id === activeId ? styles.sessionItemActive : ''}`}
                aria-current={session.id === activeId || undefined}
                disabled={disabled}
                onClick={() => onSelect(session)}
              >
                <span className={styles.sessionTitle}>{session.title}</span>
                <span className={styles.sessionTime}>{relativeTime(session.updatedAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
