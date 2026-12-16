// 导航栏测试：游客态头像与登录弹窗入口、下拉菜单「管理后台」按角色显隐、退出登录二次确认
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { LoginModalProvider } from '@/contexts/login-modal-context';
import { USER_ROLE } from '@/enums/auth';
import { logout as logoutApi } from '@/services/auth';
import type { AuthUser } from '@/types/auth';
import { NavBar } from './nav-bar';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

function buildUser(role: AuthUser['role']): AuthUser {
  return { id: '1', username: 'tester', nickname: '测试者', avatarUrl: '', bio: '', role, status: 1 };
}

function renderNavBar(user?: AuthUser) {
  if (user) {
    localStorage.setItem('campus:web:token', 'token-1');
    localStorage.setItem('campus:web:user', JSON.stringify(user));
  }
  return render(
    <MemoryRouter initialEntries={['/some']}>
      <CampusProvider>
        <AuthProvider>
          <LoginModalProvider>
            <Routes>
              <Route path="/" element={<div>首页内容</div>} />
              <Route path="/some" element={<NavBar />} />
              <Route path="/chat" element={<div>对话页内容</div>} />
            </Routes>
          </LoginModalProvider>
        </AuthProvider>
      </CampusProvider>
    </MemoryRouter>,
  );
}

/** 登录态下拉菜单为 hover 触发，菜单渲染在 body 下 */
async function openDropdown() {
  await userEvent.hover(screen.getByText('测试者'));
  await screen.findByText('退出登录');
}

describe('NavBar', () => {
  beforeEach(() => {
    vi.mocked(logoutApi).mockReset();
  });

  it('游客态展示未登录头像，点击弹出登录弹窗', async () => {
    renderNavBar();
    expect(screen.getByText('未登录')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '登录' }));
    expect(await screen.findByPlaceholderText('请输入用户名')).toBeInTheDocument();
  });

  it('普通用户下拉菜单无管理后台入口', async () => {
    renderNavBar(buildUser(USER_ROLE.USER));
    await openDropdown();

    expect(screen.getByText('修改密码')).toBeInTheDocument();
    expect(screen.queryByText('管理后台')).not.toBeInTheDocument();
  });

  it('管理员下拉菜单展示管理后台入口', async () => {
    renderNavBar(buildUser(USER_ROLE.ADMIN));
    await openDropdown();

    expect(screen.getByText('管理后台')).toBeInTheDocument();
  });

  it('退出登录需二次确认，确认后清态并回首页', async () => {
    vi.mocked(logoutApi).mockResolvedValue(undefined);
    renderNavBar(buildUser(USER_ROLE.USER));
    await openDropdown();
    await userEvent.click(screen.getByText('退出登录'));
    expect(await screen.findByText('确定退出登录吗？')).toBeInTheDocument();

    // antd 按钮两个汉字间有自动空格
    await userEvent.click(screen.getByRole('button', { name: /确\s*定/ }));

    expect(await screen.findByText('首页内容')).toBeInTheDocument();
    expect(await screen.findByText('已退出登录')).toBeInTheDocument();
    expect(logoutApi).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('顶部导航「AI 助手」跳转对话页', async () => {
    renderNavBar();

    await userEvent.click(screen.getByRole('link', { name: 'AI 助手' }));
    expect(await screen.findByText('对话页内容')).toBeInTheDocument();
  });

  it('取消确认不退出', async () => {
    renderNavBar(buildUser(USER_ROLE.USER));
    await openDropdown();
    await userEvent.click(screen.getByText('退出登录'));
    expect(await screen.findByText('确定退出登录吗？')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /取\s*消/ }));
    expect(logoutApi).not.toHaveBeenCalled();
    expect(screen.getByText('测试者')).toBeInTheDocument();
  });
});
