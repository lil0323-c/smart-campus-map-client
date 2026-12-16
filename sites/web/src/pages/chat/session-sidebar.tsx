// 会话历史侧栏（仅登录用户渲染）：新对话入口 + 会话列表（标题 + 相对时间，按最近活跃倒序），
// 当前会话高亮，点击加载完整历史；流式期间禁止切换（避免打断进行中的回答）。
// 会话项 hover 出现「···」菜单：重命名为内联编辑（Enter/失焦确认、Esc 取消），删除需二次确认
import { App as AntdApp, Button, Dropdown, Input } from 'antd';
import { useState } from 'react';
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
  /** 流式期间禁止切换/新建/重命名/删除 */
  disabled?: boolean;
  onSelect: (session: AiSession) => void;
  onCreate: () => void;
  /** 重命名：返回 true 表示已应用（接口失败时页面层已提示，编辑态保留待用户重试或取消） */
  onRename: (session: AiSession, title: string) => Promise<boolean>;
  /** 删除：接口失败时页面层已提示且列表不变，这里只需等待完成关闭确认框 */
  onDelete: (session: AiSession) => Promise<void>;
}

export function SessionSidebar({
  sessions,
  activeId,
  disabled,
  onSelect,
  onCreate,
  onRename,
  onDelete,
}: SessionSidebarProps) {
  const { modal } = AntdApp.useApp();
  // 内联重命名编辑态：editingId 命中的会话项标题换成输入框
  const [editingId, setEditingId] = useState<string>();
  const [editingValue, setEditingValue] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const startRename = (session: AiSession) => {
    setEditingId(session.id);
    setEditingValue(session.title);
  };

  const confirmRename = async (session: AiSession) => {
    if (savingRename) {
      return;
    }
    const title = editingValue.trim();
    // 空标题或与原标题相同：不打扰接口，直接退出编辑
    if (!title || title === session.title) {
      setEditingId(undefined);
      return;
    }
    setSavingRename(true);
    try {
      if (await onRename(session, title)) {
        setEditingId(undefined);
      }
    } finally {
      setSavingRename(false);
    }
  };

  /** 删除二次确认（onOk 返回 promise，确认按钮自动 loading 直到删除完成） */
  const confirmDelete = (session: AiSession) => {
    modal.confirm({
      title: '删除会话',
      content: `确定删除「${session.title}」吗？删除后不可恢复。`,
      okText: '删除',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => onDelete(session),
    });
  };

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
            <li key={session.id} className={styles.sessionRow}>
              {editingId === session.id ? (
                <Input
                  value={editingValue}
                  autoFocus
                  disabled={savingRename}
                  onChange={(e) => setEditingValue(e.target.value)}
                  onPressEnter={() => void confirmRename(session)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setEditingId(undefined);
                    }
                  }}
                  onBlur={() => void confirmRename(session)}
                />
              ) : (
                <>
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
                  <Dropdown
                    trigger={['click']}
                    menu={{
                      items: [
                        { key: 'rename', label: '重命名' },
                        { key: 'delete', label: '删除', danger: true },
                      ],
                      onClick: ({ key }) => {
                        if (key === 'rename') {
                          startRename(session);
                        } else {
                          confirmDelete(session);
                        }
                      },
                    }}
                  >
                    <button
                      type="button"
                      className={styles.sessionMore}
                      aria-label="会话操作"
                      disabled={disabled}
                    >
                      ···
                    </button>
                  </Dropdown>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
