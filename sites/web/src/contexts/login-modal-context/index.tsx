// 登录弹窗 Provider：全局唯一弹窗实例，任何需登录的操作通过 openLoginModal 就地弹窗登录。
// 401 出口也在此注册：接口报凭证失效时清登录态并弹窗提示重新登录（页面不做登录限制，不整页跳转）。
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LoginModal } from '../../components/login-modal';
import type { LoginModalOptions } from '../../components/login-modal';
import { useAuth } from '../../hooks/use-auth';
import { setUnauthorizedHandler } from '../../services/core/request';
import { LoginModalContext } from './context';

interface ModalState {
  open: boolean;
  options?: LoginModalOptions;
}

export function LoginModalProvider({ children }: { children: ReactNode }) {
  const { clearAuth } = useAuth();
  const [modalState, setModalState] = useState<ModalState>({ open: false });

  const openLoginModal = useCallback((options?: LoginModalOptions) => {
    setModalState({ open: true, options });
  }, []);

  const closeModal = useCallback(() => {
    setModalState((prev) => ({ ...prev, open: false }));
  }, []);

  // 401 出口：凭证失效时清登录态并弹登录弹窗，就地重新登录不打断当前页面
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAuth();
      openLoginModal({ message: '登录已过期，请重新登录' });
    });
  }, [clearAuth, openLoginModal]);

  const value = useMemo(() => ({ openLoginModal }), [openLoginModal]);
  return (
    <LoginModalContext.Provider value={value}>
      {children}
      <LoginModal open={modalState.open} options={modalState.options} onClose={closeModal} />
    </LoginModalContext.Provider>
  );
}
