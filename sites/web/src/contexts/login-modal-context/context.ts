// 登录弹窗上下文定义（与 Provider 分文件：非组件文件，避免 react-refresh 规则告警）
import { createContext } from 'react';
import type { LoginModalOptions } from '../../components/login-modal';

export interface LoginModalContextValue {
  /** 打开登录弹窗；options.onSuccess 在登录成功后触发，用于继续原操作 */
  openLoginModal: (options?: LoginModalOptions) => void;
}

export const LoginModalContext = createContext<LoginModalContextValue | null>(null);
