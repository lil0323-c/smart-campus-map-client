// SSE 流式底座：全站唯一允许使用 fetch 的文件（ESLint 白名单）。
// 场景：POST + 自定义头的流式响应（EventSource 只支持 GET 且无法自定义头，axios 不支持流式）。
// 职责：Authorization 注入、401 静默刷新并重放（与 axios 拦截器共用同一套单飞刷新）、SSE 帧增量解析。
// 错误收敛为 ApiError 抛出，不弹 Toast：流式场景的错误 UI（如聊天气泡重试）由调用方决定。
import { ApiError, getToken, refreshTokenOnce, triggerUnauthorized } from './request';
import type { ApiResponse } from '@/types/api';

const SSE_BASE_URL = '/api';

/** 一条解析完成的 SSE 消息 */
export interface SseMessage {
  /** 事件名（event: 字段；缺省为空串，由调用方决定是否忽略） */
  event: string;
  /** data 字段（同一事件的多行 data 按 SSE 规范用 \n 拼接） */
  data: string;
}

/**
 * 增量式 SSE 帧解析器：push(text) 喂入解码后的文本，完整帧经 onMessage 分发；
 * end() 冲刷尾部未以空行结尾的帧。纯字符串处理，独立可测。
 */
export function createSseParser(onMessage: (message: SseMessage) => void) {
  let buffer = '';
  let event = '';
  let dataLines: string[] = [];

  const dispatch = () => {
    // 无 data 行的帧（注释心跳、event-only 探测帧）不分发
    if (dataLines.length > 0) {
      onMessage({ event, data: dataLines.join('\n') });
    }
    event = '';
    dataLines = [];
  };

  const processLine = (rawLine: string) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line === '') {
      // 空行是帧边界
      dispatch();
      return;
    }
    // 冒号开头的行是注释（常用于心跳）
    if (line.startsWith(':')) {
      return;
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    // 规范：value 首个空格需去除
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      event = value;
    } else if (field === 'data') {
      dataLines.push(value);
    }
    // id / retry 等字段当前无消费者，忽略
  };

  return {
    push(text: string): void {
      buffer += text;
      const lines = buffer.split('\n');
      // 末行可能残缺（跨 chunk），留待下次拼接
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        processLine(line);
      }
    },
    end(): void {
      if (buffer) {
        processLine(buffer);
        buffer = '';
      }
      dispatch();
    },
  };
}

export interface PostSseOptions {
  /** JSON 请求体 */
  body?: unknown;
  /** 外部中止信号（停止生成等） */
  signal?: AbortSignal;
  /** 每条解析完成的 SSE 消息 */
  onMessage: (message: SseMessage) => void;
}

function postStream(url: string, options: PostSseOptions): Promise<Response> {
  const token = getToken();
  return fetch(`${SSE_BASE_URL}${url}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'text/event-stream',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(options.body ?? {}),
    signal: options.signal ?? null,
  });
}

/** 非 2xx 响应收敛为 ApiError：优先业务信封，兜底 HTTP 状态码 */
async function toApiError(response: Response): Promise<ApiError> {
  try {
    const envelope = (await response.json()) as Partial<ApiResponse<unknown>>;
    if (typeof envelope.message === 'string' && envelope.message) {
      return new ApiError(envelope.code ?? response.status, envelope.message);
    }
  } catch {
    // 响应体非 JSON（网关错误页等），落入状态码兜底
  }
  return new ApiError(response.status, `请求失败（${response.status}）`);
}

/**
 * 发起 SSE POST 请求并逐条分发消息，流结束后 resolve。
 * 401 且有会话时静默刷新 token 并重放一次；最终 401 触发未授权出口（清态 + 登录弹窗）。
 */
export async function postSse(url: string, options: PostSseOptions): Promise<void> {
  let response = await postStream(url, options);
  if (response.status === 401 && getToken()) {
    try {
      await refreshTokenOnce();
      response = await postStream(url, options);
    } catch {
      // 刷新失败，落入下方统一失败处理
    }
  }
  if (!response.ok) {
    if (response.status === 401) {
      triggerUnauthorized();
    }
    throw await toApiError(response);
  }
  if (!response.body) {
    throw new ApiError(-1, '流式响应为空');
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const parser = createSseParser(options.onMessage);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    parser.push(decoder.decode(value, { stream: true }));
  }
  parser.push(decoder.decode());
  parser.end();
}
