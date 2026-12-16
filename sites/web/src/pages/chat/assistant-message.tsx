// 助手消息：文档流排版（无气泡背景，靠头像与间距分区），内容按 Markdown 白名单渲染；
// 流式期间末尾显示打字光标，done 后消失；底部按状态给提示与动作
// （error 可重试 / interrupted 可重新生成 / aborted 只提示不重试）
import { Button } from 'antd';
import { MarkdownView } from './markdown';
import type { ChatMessageItem } from './types';
import styles from './index.module.scss';

/** AI 服务降级兜底提示（全站统一标准用语） */
const AI_UNAVAILABLE_HINT = 'AI 助手暂时不可用，请稍后再试';

interface AssistantMessageProps {
  message: ChatMessageItem;
  /** 原地重试（错误/断流时复位本气泡重新生成），参数为消息本地 ID */
  onRetry: (assistantId: string) => void;
}

interface MessageFootProps {
  hint?: string;
  actionLabel?: string;
  onAction?: () => void;
}

/** 消息底部行：状态提示 + 可选动作（重试/重新生成） */
function MessageFoot({ hint, actionLabel, onAction }: MessageFootProps) {
  return (
    <div className={styles.messageFoot}>
      {hint && <span className={styles.footHint}>{hint}</span>}
      {actionLabel && (
        <Button type="link" size="small" onClick={onAction}>
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export function AssistantMessage({ message, onRetry }: AssistantMessageProps) {
  return (
    <div className={styles.rowAssistant}>
      <span className={styles.avatar}>AI</span>
      <div className={styles.assistantBody}>
        {message.status === 'pending' ? (
          <span className={styles.thinking}>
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
          <>
            <MarkdownView content={message.content} />
            {message.status === 'streaming' && (
              <span data-testid="typing-cursor" className={styles.cursor} aria-hidden="true" />
            )}
          </>
        )}
        {/* 卡片块挂载点：后续接入地点能力时，本消息关联的地点卡片在此渲染（协议未定，仅占位） */}
        <div className={styles.assistantCards} />
        {message.status === 'error' && (
          <MessageFoot
            hint={message.content ? AI_UNAVAILABLE_HINT : undefined}
            actionLabel="点击重试"
            onAction={() => onRetry(message.id)}
          />
        )}
        {message.status === 'interrupted' && (
          <MessageFoot
            hint="回答中断，内容可能不完整"
            actionLabel="重新生成"
            onAction={() => onRetry(message.id)}
          />
        )}
        {message.status === 'aborted' && <MessageFoot hint="已停止生成" />}
      </div>
    </div>
  );
}
