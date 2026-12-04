// 登录弹窗测试：打开后展示提示语与表单、登录成功关闭并继续原操作、失败保持打开
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { USER_ROLE } from '@/enums/auth';
import { LoginModalProvider } from '@/contexts/login-modal-context';
import { useLoginModal } from '@/hooks/use-login-modal';
import { login as loginApi } from '@/services/auth';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

function Trigger({ onSuccess }: { onSuccess?: () => void }) {
  const { openLoginModal } = useLoginModal();
  return (
    <button
      type="button"
      onClick={() => openLoginModal({ message: '登录后可发送消息', onSuccess })}
    >
      触发操作
    </button>
  );
}

function renderModal(onSuccess?: () => void) {
  return render(
    <MemoryRouter>
      <CampusProvider>
        <AuthProvider>
          <LoginModalProvider>
            <Trigger onSuccess={onSuccess} />
          </LoginModalProvider>
        </AuthProvider>
      </CampusProvider>
    </MemoryRouter>,
  );
}

const mockUser = {
  id: '1',
  username: 'tester',
  nickname: '测试者',
  avatarUrl: '',
  bio: '',
  role: USER_ROLE.USER,
  status: 1 as const,
};

describe('LoginModal', () => {
  beforeEach(() => {
    vi.mocked(loginApi).mockReset();
  });

  it('打开弹窗展示提示语与登录表单', async () => {
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: '触发操作' }));
    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('请输入用户名')).toBeInTheDocument();
    expect(screen.getByPlaceholderText('请输入密码')).toBeInTheDocument();
    expect(screen.getByText('注册账号')).toBeInTheDocument();
  });

  it('登录成功关闭弹窗并继续原操作', async () => {
    vi.mocked(loginApi).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    const onSuccess = vi.fn();
    renderModal(onSuccess);
    await userEvent.click(screen.getByRole('button', { name: '触发操作' }));
    await userEvent.type(await screen.findByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'abc12345');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(loginApi).toHaveBeenCalledWith({ username: 'tester', password: 'abc12345' });
    // jsdom 不触发 CSS 过渡结束事件，antd 关闭动画停在 leave 态（DOM 不移除），
    // 以「进入关闭动画」断言弹窗已关闭
    expect(document.querySelector('.ant-modal')).toHaveClass('ant-zoom-leave');
    expect(localStorage.getItem('campus:web:token')).toBe('token-1');
  });

  it('登录失败弹窗保持打开且不写入登录态', async () => {
    vi.mocked(loginApi).mockRejectedValue(new Error('用户名或密码错误'));
    const onSuccess = vi.fn();
    renderModal(onSuccess);
    await userEvent.click(screen.getByRole('button', { name: '触发操作' }));
    await userEvent.type(await screen.findByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'abc12345');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    await waitFor(() => expect(loginApi).toHaveBeenCalled());
    expect(screen.getByPlaceholderText('请输入用户名')).toBeInTheDocument();
    expect(onSuccess).not.toHaveBeenCalled();
    expect(localStorage.getItem('campus:web:token')).toBeNull();
  });

  it('关闭后重开表单已重置（不残留上次输入）', async () => {
    renderModal();
    await userEvent.click(screen.getByRole('button', { name: '触发操作' }));
    await userEvent.type(await screen.findByPlaceholderText('请输入用户名'), 'tester');

    // antd 关闭按钮无可用无障碍名，按类名取（实现细节，仅限此一处）
    await userEvent.click(document.querySelector('.ant-modal-close') as HTMLElement);
    // 重开
    await userEvent.click(screen.getByRole('button', { name: '触发操作' }));

    expect(await screen.findByPlaceholderText('请输入用户名')).toHaveValue('');
    expect(screen.getByPlaceholderText('请输入密码')).toHaveValue('');
  });
});
