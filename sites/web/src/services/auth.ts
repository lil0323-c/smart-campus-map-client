// 认证接口（/api/auth）
// 经 services/core/request.ts 发出：统一 token 注入、信封解包、错误提示。
// 请求经 vite.config.ts 的 /api 代理转发到后端（默认 http://localhost:8080）。
import { post } from './core/request';
import type { ChangePasswordParams, LoginParams, LoginResult, RegisterParams } from '../types/auth';

/** 注册（成功即登录，返回 token 与用户信息） */
export function register(params: RegisterParams): Promise<LoginResult> {
  return post<LoginResult>('/auth/register', params);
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
