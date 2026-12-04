// 认证接口（/api/auth）
// 经 services/core/request.ts 发出：统一 token 注入、信封解包、错误提示。
// 请求经 vite.config.ts 的 /api 代理转发到后端（默认 http://localhost:8080）。
import { get, post } from './core/request';
import type { AuthUser, ChangePasswordParams, LoginParams, LoginResult, RegisterParams } from '@/types/auth';

/** 注册（成功后不自动登录，跳登录页登录；data 为空） */
export function register(params: RegisterParams): Promise<void> {
  return post<void>('/auth/register', params);
}

/** 登录（web 端固定 client=web，可被入参覆盖） */
export function login(params: LoginParams): Promise<LoginResult> {
  return post<LoginResult>('/auth/login', { client: 'web', ...params });
}

/** 退出登录（删除服务端 token，data 为空） */
export function logout(): Promise<void> {
  return post<void>('/auth/logout');
}

/** 修改密码（验证原密码后更新，成功后服务端原 token 失效需重新登录） */
export function changePassword(params: ChangePasswordParams): Promise<void> {
  return post<void>('/auth/change-password', params);
}

/** 当前登录用户（校验本地登录态是否仍有效；refresh token 联调期的手测探针） */
export function getMe(): Promise<AuthUser> {
  return get<AuthUser>('/auth/me');
}

/** 刷新访问令牌（refresh token 经 HttpOnly Cookie 携带，请求体为空）；
 * 静默调用不弹错误提示，失败由 core 的 401 出口统一处理（清态 + 弹登录弹窗）；
 * skipAuthRefresh：本请求 401 时不再触发刷新，防止自我递归 */
export function refresh(): Promise<LoginResult> {
  return post<LoginResult>('/auth/refresh', {}, { showError: false, skipAuthRefresh: true });
}
