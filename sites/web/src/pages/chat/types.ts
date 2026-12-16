// 聊天页内部类型（页面级 UI 状态，非接口契约；接口类型见 types/ai.ts）
import type { AiMessageRole } from '@/enums/ai';

/** 消息状态：pending 正在思考 → streaming 逐字上屏 → done；
 * error 可原地重试；interrupted 断线保留半截可重新生成；aborted 主动停止（无重试）。用户消息恒为 done */
export type ChatMessageStatus = 'pending' | 'streaming' | 'done' | 'error' | 'interrupted' | 'aborted';

export interface ChatMessageItem {
  /** 本地消息 ID（流式期间后端不下发消息 ID，仅用于渲染 key 与重试定位） */
  id: string;
  role: AiMessageRole;
  content: string;
  status: ChatMessageStatus;
}
