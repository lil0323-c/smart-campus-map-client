// 消息流：气泡按角色左右分布（SPEC §9.14），新内容自动滚动到底部；
// 思考中三点动画；错误/断线保留内容并给原地重试，主动停止只提示不重试
import { useEffect, useRef } from 'react';
import { Button } from 'antd';
import { AI_MESSAGE_ROLE } from '@/enums/ai';
import type { ChatMessageItem } from './types';
import styles from './index.module.scss';

interface ChatMessageListProps {
  messages: ChatMessageItem[];
  /** 原地重试（错误/断线的助手消息），参数为助手消息本地 ID */
  onRetry: (assistantId: string) => void;
}

/** AI 服务降级兜底提示（全站统一标准用语） */
const AI_UNAVAILABLE_HINT = 'AI 助手暂时不可用，请稍后再试';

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
          <div key={message.id} className={styles.rowAssistant}>
            <span className={styles.avatar}>AI</span>
            <div className={styles.bubbleWrap}>
              <div className={`${styles.bubble} ${styles.bubbleAssistant}`}>
                {message.status === 'pending' ? (
                  <span>
                    正在思考
                    <span className={styles.dots}>
                      <i>.</i>
                      <i>.</i>
                      <i>.</i>
                    </span>
                  </span>
                ) : message.status === 'error' && !message.content ? (
                  AI_UNAVAILABLE_HINT
                ) : (
                  message.content
                )}
              </div>
              {message.status === 'error' && (
                <div className={styles.messageFoot}>
                  {message.content && <span className={styles.footHint}>{AI_UNAVAILABLE_HINT}</span>}
                  <Button type="link" size="small" onClick={() => onRetry(message.id)}>
                    点击重试
                  </Button>
                </div>
              )}
              {message.status === 'interrupted' && (
                <div className={styles.messageFoot}>
                  <span className={styles.footHint}>回答中断，内容可能不完整</span>
                  <Button type="link" size="small" onClick={() => onRetry(message.id)}>
                    重新生成
                  </Button>
                </div>
              )}
              {message.status === 'aborted' && (
                <div className={styles.messageFoot}>
                  <span className={styles.footHint}>已停止生成</span>
                </div>
              )}
            </div>
          </div>
        ),
        )}
      </div>
    </div>
  );
}
