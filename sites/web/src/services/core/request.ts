// RPC 网络底座：全站唯一的 axios 封装（ESLint 已拦截其他文件直接 import axios）。
// 职责：baseURL/超时、Authorization 注入、ApiResponse 信封解包、401 处理（先静默刷新 access token
// 并重放原请求，刷新失败才走未授权出口）、统一错误提示。
// 分层约定：core/ 碰网络，业务域（services/*.ts）碰 core/，页面碰业务域。
// fetch 仅允许出现在 core/sse.ts（流式场景），RPC 一律走本文件。
import axios from 'axios';
import type { AxiosError, AxiosRequestConfig } from 'axios';
import type { ApiResponse } from '@/types/api';

declare module 'axios' {
  interface AxiosRequestConfig {
    /** 失败时是否弹全局错误提示，默认 true；调用方自定义失败 UI 时传 false（如聊天发送） */
    showError?: boolean;
    /** 跳过 401 静默刷新（刷新请求自身与已重放过的请求带此标记，防循环） */
    skipAuthRefresh?: boolean;
  }
}

/** 统一错误形态：HTTP 层错误与业务信封错误（code 非 200）都收敛为 ApiError */
export class ApiError extends Error {
  readonly code: number;

  constructor(code: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

// ---- token 存储（Authorization 头的配套关注点，放传输层；登录态语义在业务层） ----

const TOKEN_STORAGE_KEY = 'campus:web:token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setToken(token: string): void {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearToken(): void {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

// ---- 可注入出口（core 不依赖 React/路由，由应用层接线） ----

/** 全局错误提示出口：由 React 树内注入 antd message；未注入时兜底 console.error */
let notifyError: (message: string) => void = (message) => console.error(message);

export function setErrorNotifier(fn: (message: string) => void): void {
  notifyError = fn;
}

/** 401 处理：默认清 token 整页跳登录；路由就绪后由应用层注入 SPA 导航 */
let onUnauthorized: () => void = () => {
  clearToken();
  window.location.assign('/login');
};

export function setUnauthorizedHandler(fn: () => void): void {
  onUnauthorized = fn;
}

// ---- access token 静默刷新（401 时先刷新再重放原请求；刷新器由应用层注入，core 不反向依赖业务域） ----

/** 刷新器：返回新的 access token（token 写入由本层统一负责，注入方只负责调接口与同步登录态） */
let tokenRefresher: (() => Promise<string>) | null = null;
/** 单飞：并发 401 共享同一次刷新，避免刷新风暴 */
let refreshPromise: Promise<string> | null = null;

export function setTokenRefresher(fn: () => Promise<string>): void {
  tokenRefresher = fn;
}

function refreshAccessToken(): Promise<string> {
  if (!refreshPromise) {
    if (!tokenRefresher) {
      return Promise.reject(new Error('未注入 token 刷新器'));
    }
    refreshPromise = tokenRefresher().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

/** 供流式底座（core/sse.ts）复用：执行一次单飞刷新并写入新 token；失败 reject */
export async function refreshTokenOnce(): Promise<string> {
  const token = await refreshAccessToken();
  setToken(token);
  return token;
}

/** 供流式底座（core/sse.ts）复用：触发未授权出口（清态 + 登录弹窗，幂等） */
export function triggerUnauthorized(): void {
  onUnauthorized();
}

// ---- axios 单实例 ----

const instance = axios.create({
  baseURL: '/api',
  timeout: 15000,
});

instance.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/** 从各类失败中提取稳定的 code/message：优先后端信封，其次 HTTP 状态，最后网络层兜底 */
function extractError(error: AxiosError): { code: number; message: string } {
  const envelope = error.response?.data as Partial<ApiResponse<unknown>> | undefined;
  if (typeof envelope?.message === 'string' && envelope.message) {
    return { code: envelope.code ?? error.response!.status, message: envelope.message };
  }
  if (error.code === 'ECONNABORTED') {
    return { code: -1, message: '请求超时，请稍后再试' };
  }
  if (error.response) {
    return { code: error.response.status, message: `请求失败（${error.response.status}）` };
  }
  return { code: -1, message: '网络异常，请检查网络后重试' };
}

function maybeNotify(config: AxiosRequestConfig | undefined, message: string): void {
  if (config?.showError !== false) {
    notifyError(message);
  }
}

instance.interceptors.response.use(
  (response) => {
    const envelope = response.data as ApiResponse<unknown>;
    if (envelope.code === 200) {
      // 解包信封，业务代码直接拿 data。axios 拦截器类型签名只允许返回 AxiosResponse，
      // 无法表达解包语义（axios 官方已知限制），此处断言绕过，真实类型由下方 get/post 收敛
      return envelope.data as unknown as typeof response;
    }
    const apiError = new ApiError(envelope.code, envelope.message || '请求失败，请稍后再试');
    maybeNotify(response.config, apiError.message);
    return Promise.reject(apiError);
  },
  async (error: unknown) => {
    // 主动取消不算失败，原样抛出由调用方处理，不弹提示
    if (axios.isCancel(error)) {
      return Promise.reject(error);
    }
    const axiosError = error as AxiosError;
    const { code, message } = extractError(axiosError);
    const config = axiosError.config;
    if (axiosError.response?.status === 401) {
      // 401 不弹错误 Toast：统一由未授权出口（清态 + 登录弹窗）向用户解释。
      // 有会话（token 在）才尝试静默刷新；游客 401 是操作未授权，直接走出口，不白发刷新请求
      if (config && !config.skipAuthRefresh && getToken()) {
        const refresh = refreshAccessToken();
        try {
          setToken(await refresh);
          config.skipAuthRefresh = true;
          return instance(config);
        } catch {
          // 刷新失败落入未授权出口
        }
      }
      // 出口幂等（清态 + 弹窗均为可重复执行），并发去重在弹窗层（openLoginModal 已打开时不重复设置）
      onUnauthorized();
      return Promise.reject(new ApiError(code, message));
    }
    maybeNotify(config, message);
    return Promise.reject(new ApiError(code, message));
  },
);

/** 业务调用的请求选项（只暴露需要的配置，收敛使用面） */
export type RequestOptions = Pick<
  AxiosRequestConfig,
  'params' | 'signal' | 'timeout' | 'showError' | 'skipAuthRefresh'
>;

// 拦截器已解包信封，实例方法的真实返回是 data 本体，这里用断言对齐类型
export function get<T>(url: string, options?: RequestOptions): Promise<T> {
  return instance.get(url, options) as unknown as Promise<T>;
}

export function post<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return instance.post(url, data, options) as unknown as Promise<T>;
}

export function patch<T>(url: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return instance.patch(url, data, options) as unknown as Promise<T>;
}

/** delete 是保留字，按惯例命名 del */
export function del<T>(url: string, options?: RequestOptions): Promise<T> {
  return instance.delete(url, options) as unknown as Promise<T>;
}
