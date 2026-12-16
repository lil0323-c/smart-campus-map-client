// AI 对话接口（/api/ai）
// 经 services/core/request.ts 发出：统一 token 注入、信封解包、错误提示。
// 流式问答（/chat/stream）经 services/core/sse.ts 发出（fetch 流式解析，axios 不支持 SSE）。
import { ApiError, del, get, patch } from './core/request';
import { postSse } from './core/sse';
import type { AiChatParams, AiMessage, AiSession } from '@/types/ai';

/** 会话列表（当前用户，按最近活跃倒序） */
export function getSessions(): Promise<AiSession[]> {
  return get<AiSession[]>('/ai/sessions');
}

/** 指定会话的全部消息（按时间正序） */
export function getMessages(sessionId: string): Promise<AiMessage[]> {
  return get<AiMessage[]>(`/ai/sessions/${sessionId}/messages`);
}

/** 重命名会话 */
export function renameSession(sessionId: string, title: string): Promise<void> {
  return patch<void>(`/ai/sessions/${sessionId}`, { title });
}

/** 删除会话（服务端物理删除，连带消息与用量记录） */
export function deleteSession(sessionId: string): Promise<void> {
  return del<void>(`/ai/sessions/${sessionId}`);
}

// ---- 流式问答（POST /api/ai/chat/stream） ----
// 帧格式（与后端实测核对）：delta 的 data 为原始文本（可能多行拼接）；done 的 data 为
// JSON 编码的会话 ID 字符串；error 的 data 防御性兼容 JSON 对象/JSON 字符串/原始文本。

export interface AiChatStreamHandlers {
  /** 增量文本（delta 事件） */
  onDelta: (delta: string) => void;
  /** 流正常结束（done 事件），携带会话 ID（新会话在此拿到） */
  onDone?: (sessionId: string) => void;
  /** 流式过程中的业务错误（error 事件）；HTTP 层错误走 reject */
  onError?: (error: ApiError) => void;
}

/** done 载荷：JSON 编码的会话 ID（实测 data:"8"），兼容裸值 */
function parseDoneSessionId(data: string): string {
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed === 'string' || typeof parsed === 'number') {
      return String(parsed);
    }
  } catch {
    // 非 JSON，按裸值处理
  }
  return data;
}

/** error 载荷：防御性兼容 {code,message} 对象、JSON 字符串、原始文本 */
function parseStreamError(data: string): ApiError {
  try {
    const parsed: unknown = JSON.parse(data);
    if (typeof parsed === 'object' && parsed !== null && 'message' in parsed) {
      const { code, message } = parsed as { code?: number; message: string };
      return new ApiError(code ?? -1, message);
    }
    if (typeof parsed === 'string') {
      return new ApiError(-1, parsed);
    }
  } catch {
    // 非 JSON，按原始文本处理
  }
  // 兜底文案与对话页「AI 助手暂时不可用」提示统一口径
  return new ApiError(-1, data || 'AI 助手暂时不可用，请稍后再试');
}

/**
 * 多轮问答（SSE 流式）：resolve 表示流正常结束（可能未收到 done，如连接被截断）；
 * reject 仅 HTTP 层失败（401 已尽力静默刷新重放）。中止用 signal（AbortController）。
 */
export async function chatStream(
  params: AiChatParams,
  handlers: AiChatStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  await postSse('/ai/chat/stream', {
    body: params,
    signal,
    onMessage: ({ event, data }) => {
      if (event === 'delta') {
        handlers.onDelta(data);
      } else if (event === 'done') {
        handlers.onDone?.(parseDoneSessionId(data));
      } else if (event === 'error') {
        handlers.onError?.(parseStreamError(data));
      }
      // 未知事件忽略（前向兼容后端新增事件类型）
    },
  });
}
