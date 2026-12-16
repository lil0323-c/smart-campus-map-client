// AI 对话域类型定义
// 来源：后端 OpenAPI（Apifox 导出，servers: http://localhost:8080），接口前缀 /api/ai
import type { AiMessageRole } from '@/enums/ai';

/** AI 会话信息（GET /api/ai/sessions，按最近活跃倒序） */
export interface AiSession {
  /** 会话 ID。OpenAPI 声明为 int64，后端 Jackson 将 Long 全局序列化为字符串，前端按 string 处理 */
  id: string;
  /** 会话标题 */
  title: string;
  /** 创建时间（ISO date-time） */
  createdAt: string;
  /** 最近活跃时间（ISO date-time） */
  updatedAt: string;
}

/** 问答请求（POST /api/ai/chat/stream，AiChatDTO） */
export interface AiChatParams {
  /** 会话 ID（int64 同约定）；不传则创建新会话 */
  sessionId?: string;
  /** 用户消息，上限 2000 字符 */
  message: string;
}

/** AI 会话消息（GET /api/ai/sessions/{sessionId}/messages，按时间正序） */
export interface AiMessage {
  /** 消息 ID（int64，同会话 ID 处理约定） */
  id: string;
  /** 角色（取值见 enums/ai.ts 的 AI_MESSAGE_ROLE） */
  role: AiMessageRole;
  /** 消息内容 */
  content: string;
  /** 发送时间（ISO date-time） */
  createdAt: string;
}
