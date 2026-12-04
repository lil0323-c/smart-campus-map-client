// 登录页测试：表单校验、登录成功回跳与写态、登录失败停留
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { USER_ROLE } from '@/enums/auth';
import { login as loginApi } from '@/services/auth';
import { LoginPage } from '.';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

function renderLogin(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <CampusProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<div>首页内容</div>} />
          </Routes>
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

describe('LoginPage', () => {
  beforeEach(() => {
    vi.mocked(loginApi).mockReset();
  });

  it('空表单提交展示必填校验，不发起请求', async () => {
    renderLogin();
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));
    expect(await screen.findByText('请输入用户名')).toBeInTheDocument();
    expect(screen.getByText('请输入密码')).toBeInTheDocument();
    expect(loginApi).not.toHaveBeenCalled();
  });

  it('登录成功写入登录态并回跳首页', async () => {
    vi.mocked(loginApi).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    renderLogin();
    await userEvent.type(screen.getByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'abc12345');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    expect(await screen.findByText('首页内容')).toBeInTheDocument();
    expect(loginApi).toHaveBeenCalledWith({ username: 'tester', password: 'abc12345' });
    expect(localStorage.getItem('campus:web:token')).toBe('token-1');
    expect(localStorage.getItem('campus:web:user')).toBe(JSON.stringify(mockUser));
  });

  it('登录失败停留在登录页', async () => {
    vi.mocked(loginApi).mockRejectedValue(new Error('用户名或密码错误'));
    renderLogin();
    await userEvent.type(screen.getByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'abc12345');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    // 表单仍在（未跳转），登录态未写入
    expect(await screen.findByRole('button', { name: /登\s*录/ })).toBeInTheDocument();
    expect(localStorage.getItem('campus:web:token')).toBeNull();
  });

  it('注册成功跳转预填用户名', async () => {
    renderLogin('/login?username=prefilled');
    expect(await screen.findByDisplayValue('prefilled')).toBeInTheDocument();
  });
});
