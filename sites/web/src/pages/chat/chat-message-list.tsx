// 消息流：用户消息右对齐轻气泡（纯文本），助手消息文档流排版（见 assistant-message.tsx）。
// 自动滚动「跟随但可打断」：默认滚底跟随输出；用户上翻暂停跟随，回到底部恢复；新消息到达重置为跟随
import { useEffect, useRef } from 'react';
import { AI_MESSAGE_ROLE } from '@/enums/ai';
import { AssistantMessage } from './assistant-message';
import type { ChatMessageItem } from './types';
import styles from './index.module.scss';

interface ChatMessageListProps {
  messages: ChatMessageItem[];
  /** 原地重试（错误/断流的助手消息），参数为助手消息本地 ID */
  onRetry: (assistantId: string) => void;
}

export function ChatMessageList({ messages, onRetry }: ChatMessageListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  // 滚动跟随意图：只由用户滚动事件改写，内容增长本身不改变它
  const followRef = useRef(true);
  const prevCountRef = useRef(0);
  const prevFirstIdRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const el = listRef.current;
    if (!el) {
      return;
    }
    // 两类情况重置为跟随：条数增长（发送新消息）；首条消息 id 变化（载入历史会话整体替换，
    // 条数可能持平甚至变少，且替换不触发 scroll 事件，跟随意图需在此恢复）
    const firstId = messages[0]?.id;
    if (messages.length > prevCountRef.current || (firstId && firstId !== prevFirstIdRef.current)) {
      followRef.current = true;
    }
    prevCountRef.current = messages.length;
    prevFirstIdRef.current = firstId;
    if (followRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  /** 用户滚动时按是否贴底更新跟随意图（容差覆盖小数像素误差） */
  const handleScroll = () => {
    const el = listRef.current;
    if (el) {
      followRef.current = el.scrollHeight - el.scrollTop - el.clientHeight <= 2;
    }
  };

  return (
    <div className={styles.messages} ref={listRef} onScroll={handleScroll}>
      <div className={styles.messagesInner}>
        {messages.map((message) =>
          message.role === AI_MESSAGE_ROLE.USER ? (
            <div key={message.id} className={styles.rowUser}>
              <div className={`${styles.bubble} ${styles.bubbleUser}`}>{message.content}</div>
            </div>
          ) : (
            <AssistantMessage key={message.id} message={message} onRetry={onRetry} />
          ),
        )}
      </div>
    </div>
  );
}
