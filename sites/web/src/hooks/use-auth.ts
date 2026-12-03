import { useContext } from 'react';
import { AuthContext } from '../contexts/auth-context/context';

/** 读取登录态（user / login / logout / changePassword），必须在 AuthProvider 内使用 */
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth 必须在 AuthProvider 内使用');
  }
  return ctx;
}
