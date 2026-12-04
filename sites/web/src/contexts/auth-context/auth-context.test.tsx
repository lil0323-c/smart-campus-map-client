// AuthProvider 单测：登录写态、退出/改密的清态分支、localStorage 水合容错、token 刷新器接线
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { USER_ROLE } from '@/enums/auth';
import { useAuth } from '@/hooks/use-auth';
import {
  changePassword as changePasswordApi,
  login as loginApi,
  logout as logoutApi,
  refresh as refreshApi,
} from '@/services/auth';
import { AuthProvider } from '.';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
  refresh: vi.fn(),
}));

// 捕获注入 core 的 token 刷新器，其余导出保持真实实现（token 存取走 localStorage）
const holder = vi.hoisted(() => ({ refresher: undefined as (() => Promise<string>) | undefined }));
vi.mock('@/services/core/request', async (importActual) => {
  const actual = await importActual<Record<string, unknown>>();
  return {
    ...actual,
    setTokenRefresher: (fn: () => Promise<string>) => {
      holder.refresher = fn;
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

/** 探针：展示当前登录态并暴露三个动作（普通 button，无 antd 自动空格） */
function Probe() {
  const { user, login, logout, changePassword } = useAuth();
  return (
    <div>
      <span>{user ? user.nickname : '未登录'}</span>
      <button type="button" onClick={() => void login({ username: 'tester', password: 'abc12345' })}>
        登录
      </button>
      <button type="button" onClick={() => void logout()}>
        退出
      </button>
      <button
        type="button"
        onClick={() => void changePassword({ oldPassword: 'abc12345', newPassword: 'new12345' })}
      >
        改密
      </button>
    </div>
  );
}

function renderAuth() {
  return render(
    <MemoryRouter initialEntries={['/probe']}>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<div>首页内容</div>} />
          <Route path="/probe" element={<Probe />} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  );
}

/** 预置已登录态（AuthProvider 从 localStorage 水合） */
function seedLoggedIn() {
  localStorage.setItem('campus:web:token', 'token-1');
  localStorage.setItem('campus:web:user', JSON.stringify(mockUser));
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.mocked(loginApi).mockReset();
    vi.mocked(logoutApi).mockReset();
    vi.mocked(changePasswordApi).mockReset();
    vi.mocked(refreshApi).mockReset();
  });

  it('登录成功写入 token 与用户信息', async () => {
    vi.mocked(loginApi).mockResolvedValue({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    renderAuth();
    await userEvent.click(screen.getByRole('button', { name: '登录' }));

    expect(await screen.findByText('测试者')).toBeInTheDocument();
    expect(localStorage.getItem('campus:web:token')).toBe('token-1');
    expect(localStorage.getItem('campus:web:user')).toBe(JSON.stringify(mockUser));
  });

  it('退出成功清空登录态并回首页', async () => {
    vi.mocked(logoutApi).mockResolvedValue(undefined);
    seedLoggedIn();
    renderAuth();
    expect(screen.getByText('测试者')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '退出' }));

    expect(await screen.findByText('首页内容')).toBeInTheDocument();
    expect(logoutApi).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('退出接口失败不阻塞本地清态', async () => {
    vi.mocked(logoutApi).mockRejectedValue(new Error('网络异常'));
    seedLoggedIn();
    renderAuth();
    await userEvent.click(screen.getByRole('button', { name: '退出' }));

    expect(await screen.findByText('首页内容')).toBeInTheDocument();
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('修改密码成功后清空登录态（不跳首页）', async () => {
    vi.mocked(changePasswordApi).mockResolvedValue(undefined);
    seedLoggedIn();
    renderAuth();
    await userEvent.click(screen.getByRole('button', { name: '改密' }));

    expect(await screen.findByText('未登录')).toBeInTheDocument();
    expect(changePasswordApi).toHaveBeenCalledWith({ oldPassword: 'abc12345', newPassword: 'new12345' });
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('localStorage 脏数据按未登录处理', () => {
    localStorage.setItem('campus:web:user', '{oops');
    renderAuth();
    expect(screen.getByText('未登录')).toBeInTheDocument();
  });

  it('token 刷新器接线：刷新成功同步最新用户信息并返回新 token', async () => {
    const refreshedUser = { ...mockUser, nickname: '新昵称' };
    vi.mocked(refreshApi).mockResolvedValue({
      accessToken: 'token-2',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: refreshedUser,
    });
    renderAuth();
    expect(holder.refresher).toBeDefined();

    let token = '';
    await act(async () => {
      token = await holder.refresher!();
    });

    expect(refreshApi).toHaveBeenCalledTimes(1);
    expect(token).toBe('token-2');
    expect(await screen.findByText('新昵称')).toBeInTheDocument();
    expect(localStorage.getItem('campus:web:user')).toBe(JSON.stringify(refreshedUser));
  });
});
