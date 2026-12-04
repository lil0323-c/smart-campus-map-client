// 登录态 Provider：持有用户信息，封装登录/退出/改密动作。
// token 存取在 core/request 层（Authorization 头配套），用户信息随登录态持久化到 localStorage。
// 401 出口由 login-modal-context 注册（清态 + 弹登录弹窗），页面不做登录限制。
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import * as authService from '@/services/auth';
import { clearToken, setToken, setTokenRefresher } from '@/services/core/request';
import type { AuthUser, ChangePasswordParams, LoginParams } from '@/types/auth';
import { AuthContext } from './context';

const USER_STORAGE_KEY = 'campus:web:user';

/** 从 localStorage 水合用户信息；脏数据按未登录处理 */
function loadUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(loadUser);
  const navigate = useNavigate();

  const clearAuth = useCallback(() => {
    clearToken();
    localStorage.removeItem(USER_STORAGE_KEY);
    setUser(null);
  }, []);

  // 注入 token 刷新器（core 不反向依赖业务域）：刷新成功后同步最新用户信息，
  // token 写入由 core 拿到返回的新 token 后统一负责
  useEffect(() => {
    setTokenRefresher(async () => {
      const result = await authService.refresh();
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(result.user));
      setUser(result.user);
      return result.accessToken;
    });
  }, []);

  const login = useCallback(async (params: LoginParams) => {
    const result = await authService.login(params);
    setToken(result.accessToken);
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(result.user));
    setUser(result.user);
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      // 通知服务端删除 token 失败不阻塞本地清态，提示由 request 层统一弹出
    }
    clearAuth();
    navigate('/');
  }, [clearAuth, navigate]);

  const changePassword = useCallback(
    async (params: ChangePasswordParams) => {
      await authService.changePassword(params);
      clearAuth();
    },
    [clearAuth],
  );

  const value = useMemo(
    () => ({ user, login, logout, changePassword, clearAuth }),
    [user, login, logout, changePassword, clearAuth],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
