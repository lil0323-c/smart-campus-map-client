// 登录弹窗 Provider：全局唯一弹窗实例，任何需登录的操作通过 openLoginModal 就地弹窗登录。
// 401 出口也在此注册：接口报凭证失效时清登录态并弹窗提示重新登录（页面不做登录限制，不整页跳转）。
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { LoginModal } from '@/components/login-modal';
import type { LoginModalOptions } from '@/components/login-modal';
import { useAuth } from '@/hooks/use-auth';
import { getToken, setUnauthorizedHandler } from '@/services/core/request';
import { LoginModalContext } from './context';

interface ModalState {
  open: boolean;
  options?: LoginModalOptions;
}

export function LoginModalProvider({ children }: { children: ReactNode }) {
  const { clearAuth } = useAuth();
  const [modalState, setModalState] = useState<ModalState>({ open: false });

  const openLoginModal = useCallback((options?: LoginModalOptions) => {
    // 已打开时不重复设置：401 出口并发触发等场景只保留一个弹窗（去重收口在此）
    setModalState((prev) => (prev.open ? prev : { open: true, options }));
  }, []);

  const closeModal = useCallback(() => {
    setModalState((prev) => ({ ...prev, open: false }));
  }, []);

  // 401 出口：清登录态并弹登录弹窗，就地重新登录不打断当前页面。
  // 仅原本有会话（token 存在）时提示「过期」；游客态 401 属于操作未授权，弹窗不带过期文案
  useEffect(() => {
    setUnauthorizedHandler(() => {
      const hadSession = !!getToken();
      clearAuth();
      openLoginModal(hadSession ? { message: '登录已过期，请重新登录' } : undefined);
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
