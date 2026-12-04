// 注册页测试：前端校验规则（密码强度规则、两次一致），成功后跳登录页预填账号
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { USER_ROLE } from '@/enums/auth';
import { register as registerApi } from '@/services/auth';
import { RegisterPage } from '.';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

function LoginProbe() {
  const location = useLocation();
  return <div>登录页 {location.search}</div>;
}

function renderRegister() {
  return render(
    <MemoryRouter initialEntries={['/register']}>
      <CampusProvider>
        <AuthProvider>
          <Routes>
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/login" element={<LoginProbe />} />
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

async function fillBaseForm() {
  await userEvent.type(screen.getByPlaceholderText('3-50 个字符，唯一'), 'tester');
  await userEvent.type(screen.getByPlaceholderText('8-64 位，含字母和数字'), 'abcd1234');
}

describe('RegisterPage', () => {
  beforeEach(() => {
    vi.mocked(registerApi).mockReset();
  });

  it('两次密码不一致时提示错误，不发起请求', async () => {
    renderRegister();
    await fillBaseForm();
    await userEvent.type(screen.getByPlaceholderText('请再次输入密码'), 'abcd12345');
    await userEvent.click(screen.getByRole('button', { name: /注\s*册/ }));

    expect(await screen.findByText('两次输入的密码不一致')).toBeInTheDocument();
    expect(registerApi).not.toHaveBeenCalled();
  });

  it('密码不含数字时提示强度规则，不发起请求', async () => {
    renderRegister();
    await userEvent.type(screen.getByPlaceholderText('3-50 个字符，唯一'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('8-64 位，含字母和数字'), 'abcdefgh');
    await userEvent.type(screen.getByPlaceholderText('请再次输入密码'), 'abcdefgh');
    await userEvent.click(screen.getByRole('button', { name: /注\s*册/ }));

    expect(await screen.findByText('8-64 位，需包含字母和数字')).toBeInTheDocument();
    expect(registerApi).not.toHaveBeenCalled();
  });

  it('注册成功跳登录页并预填账号', async () => {
    vi.mocked(registerApi).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    renderRegister();
    await fillBaseForm();
    await userEvent.type(screen.getByPlaceholderText('请再次输入密码'), 'abcd1234');
    await userEvent.click(screen.getByRole('button', { name: /注\s*册/ }));

    expect(await screen.findByText('登录页 ?username=tester')).toBeInTheDocument();
    expect(registerApi).toHaveBeenCalledWith({ username: 'tester', password: 'abcd1234' });
  });
});
