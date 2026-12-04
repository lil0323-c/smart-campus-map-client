// 登录弹窗 Provider 单测：openLoginModal 弹窗/关闭流转、401 出口清态并弹窗
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { USER_ROLE } from '@/enums/auth';
import { useAuth } from '@/hooks/use-auth';
import { useLoginModal } from '@/hooks/use-login-modal';
import { LoginModalProvider } from '.';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

// 捕获 401 处理器：core/request 其余导出保持真实实现（token 存取走 localStorage）
const holder = vi.hoisted(() => ({ unauthorized: undefined as (() => void) | undefined }));
vi.mock('@/services/core/request', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    setUnauthorizedHandler: (fn: () => void) => {
      holder.unauthorized = fn;
    },
  };
});

const mockUser = {
  id: '1',
  username: 'tester',
  nickname: '测试者',
  avatarUrl: '',
  bio: '',
  role: USER_ROLE.USER,
  status: 1 as const,
};

/** 探针：展示登录态并暴露 openLoginModal 触发入口（普通 button，无 antd 自动空格） */
function Probe() {
  const { user } = useAuth();
  const { openLoginModal } = useLoginModal();
  return (
    <div>
      <span>{user ? user.nickname : '未登录'}</span>
      <button type="button" onClick={() => openLoginModal({ message: '登录后可发送消息' })}>
        触发登录
      </button>
    </div>
  );
}

function renderProvider() {
  return render(
    <MemoryRouter>
      <CampusProvider>
        <AuthProvider>
          <LoginModalProvider>
            <Probe />
          </LoginModalProvider>
        </AuthProvider>
      </CampusProvider>
    </MemoryRouter>,
  );
}

describe('LoginModalProvider', () => {
  beforeEach(() => {
    holder.unauthorized = undefined;
  });

  it('openLoginModal 弹出带提示语的登录弹窗', async () => {
    renderProvider();
    await userEvent.click(screen.getByRole('button', { name: '触发登录' }));

    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('请输入用户名')).toBeInTheDocument();
  });

  it('关闭按钮收起弹窗', async () => {
    renderProvider();
    await userEvent.click(screen.getByRole('button', { name: '触发登录' }));
    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();

    // antd 关闭按钮无可用无障碍名，按类名取（实现细节，仅限此一处）
    const closeBtn = document.querySelector('.ant-modal-close');
    expect(closeBtn).not.toBeNull();
    await userEvent.click(closeBtn as HTMLElement);
    // jsdom 不触发 CSS transitionend，antd Modal 会停在 ant-zoom-leave 离场态，以此断言已触发关闭
    expect(document.querySelector('.ant-modal')).toHaveClass('ant-zoom-leave');
  });

  it('401 出口清空登录态并弹重新登录提示', async () => {
    localStorage.setItem('campus:web:token', 'token-1');
    localStorage.setItem('campus:web:user', JSON.stringify(mockUser));
    renderProvider();
    expect(screen.getByText('测试者')).toBeInTheDocument();
    expect(holder.unauthorized).toBeDefined();

    act(() => holder.unauthorized?.());

    expect(await screen.findByText('登录已过期，请重新登录')).toBeInTheDocument();
    expect(screen.getByText('未登录')).toBeInTheDocument();
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('游客态 401 弹登录弹窗但不带过期文案', async () => {
    renderProvider();
    act(() => holder.unauthorized?.());

    // 弹窗打开、无「登录已过期」提示（游客本就没有会话）
    expect(await screen.findByPlaceholderText('请输入用户名')).toBeInTheDocument();
    expect(screen.queryByText('登录已过期，请重新登录')).not.toBeInTheDocument();
  });

  it('出口并发触发只保留一个弹窗（去重收口在弹窗层）', async () => {
    localStorage.setItem('campus:web:token', 'token-1');
    renderProvider();

    // 模拟并发 401：出口被连续触发多次
    act(() => {
      holder.unauthorized?.();
      holder.unauthorized?.();
    });

    expect(await screen.findByText('登录已过期，请重新登录')).toBeInTheDocument();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
  });
});
