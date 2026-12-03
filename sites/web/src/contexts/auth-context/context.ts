// 登录态上下文定义（与 Provider 分文件：非组件文件，避免 react-refresh 规则告警）
import { createContext } from 'react';
import type { AuthUser, ChangePasswordParams, LoginParams } from '../../types/auth';

/** 登录态上下文：user 为 null 表示未登录 */
export interface AuthContextValue {
  user: AuthUser | null;
  /** 登录成功写入 token 与用户信息；失败抛 ApiError（提示由 request 层统一弹出） */
  login: (params: LoginParams) => Promise<void>;
  /** 退出登录：通知服务端删除 token（失败不阻塞），清空本地登录态并回首页 */
  logout: () => Promise<void>;
  /** 修改密码成功后清空登录态（调用方负责引导重新登录） */
  changePassword: (params: ChangePasswordParams) => Promise<void>;
  /** 清空本地登录态（token + 用户信息）；401 处理与退出登录复用 */
  clearAuth: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
