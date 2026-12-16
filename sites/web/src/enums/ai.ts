// AI 对话域值级枚举（类型定义归 types/ai.ts，与 services/ai.ts 同域对应）

/** 会话消息角色（AiMessage.role 的取值） */
export const AI_MESSAGE_ROLE = {
  USER: 'user',
  ASSISTANT: 'assistant',
} as const;

/** 消息角色联合类型：'user' | 'assistant' */
export type AiMessageRole = (typeof AI_MESSAGE_ROLE)[keyof typeof AI_MESSAGE_ROLE];
