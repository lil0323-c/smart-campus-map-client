// 消息流：用户消息右对齐轻气泡（纯文本），助手消息文档流排版（见 assistant-message.tsx）；
// 新内容自动滚动到底部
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

  useEffect(() => {
    const el = listRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages]);

  return (
    <div className={styles.messages} ref={listRef}>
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
