// 读取登录弹窗上下文；必须在 LoginModalProvider 内使用
import { useContext } from 'react';
import { LoginModalContext } from '../contexts/login-modal-context/context';

export function useLoginModal() {
  const ctx = useContext(LoginModalContext);
  if (!ctx) {
    throw new Error('useLoginModal 必须在 LoginModalProvider 内使用');
  }
  return ctx;
}
