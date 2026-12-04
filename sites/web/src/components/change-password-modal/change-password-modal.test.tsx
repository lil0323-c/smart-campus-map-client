// 修改密码弹窗测试：先校验后二次确认（校验失败不弹确认框）、确认后提交、成功清态并弹登录弹窗
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { LoginModalProvider } from '@/contexts/login-modal-context';
import { USER_ROLE } from '@/enums/auth';
import { changePassword as changePasswordApi } from '@/services/auth';
import { ChangePasswordModal } from '.';

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

const CONFIRM_CONTENT = '修改成功后将退出登录，需要使用新密码重新登录。确定修改吗？';

function renderModal(onClose = vi.fn()) {
  localStorage.setItem('campus:web:token', 'token-1');
  localStorage.setItem(
    'campus:web:user',
    JSON.stringify({
      id: '1',
      username: 'tester',
      nickname: '测试者',
      avatarUrl: '',
      bio: '',
      role: USER_ROLE.USER,
      status: 1,
    }),
  );
  render(
    <MemoryRouter>
      <CampusProvider>
        <AuthProvider>
          <LoginModalProvider>
            <ChangePasswordModal open onClose={onClose} />
          </LoginModalProvider>
        </AuthProvider>
      </CampusProvider>
    </MemoryRouter>,
  );
  return onClose;
}

async function fillForm(confirmPassword = 'new12345') {
  await userEvent.type(screen.getByPlaceholderText('请输入旧密码'), 'abc12345');
  await userEvent.type(screen.getByPlaceholderText('8-64 位，含字母和数字'), 'new12345');
  await userEvent.type(screen.getByPlaceholderText('请再次输入新密码'), confirmPassword);
}

/** 二次确认弹窗是后渲染的 dialog，取最后一个 */
function confirmDialog() {
  const dialogs = screen.getAllByRole('dialog');
  return within(dialogs[dialogs.length - 1]);
}

describe('ChangePasswordModal', () => {
  beforeEach(() => {
    vi.mocked(changePasswordApi).mockReset();
  });

  it('表单校验未通过时不弹确认框、不提交', async () => {
    renderModal();
    await fillForm('new12346');
    await userEvent.click(screen.getByRole('button', { name: '确认修改' }));

    expect(await screen.findByText('两次输入的密码不一致')).toBeInTheDocument();
    expect(screen.queryByText(CONFIRM_CONTENT)).not.toBeInTheDocument();
    expect(changePasswordApi).not.toHaveBeenCalled();
  });

  it('确认后提交，成功清空登录态并弹登录弹窗', async () => {
    vi.mocked(changePasswordApi).mockResolvedValue(undefined);
    const onClose = renderModal();
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: '确认修改' }));
    expect(await screen.findByText(CONFIRM_CONTENT)).toBeInTheDocument();

    await userEvent.click(confirmDialog().getByRole('button', { name: '确定修改' }));

    expect(changePasswordApi).toHaveBeenCalledWith({ oldPassword: 'abc12345', newPassword: 'new12345' });
    // 成功反馈（Toast + 登录弹窗提示语同一文案）
    expect((await screen.findAllByText('密码已修改，请重新登录')).length).toBeGreaterThan(0);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('campus:web:token')).toBeNull();
    expect(localStorage.getItem('campus:web:user')).toBeNull();
  });

  it('确认框取消则不提交', async () => {
    renderModal();
    await fillForm();
    await userEvent.click(screen.getByRole('button', { name: '确认修改' }));
    expect(await screen.findByText(CONFIRM_CONTENT)).toBeInTheDocument();

    // antd 按钮两个汉字间有自动空格
    await userEvent.click(confirmDialog().getByRole('button', { name: /取\s*消/ }));
    expect(changePasswordApi).not.toHaveBeenCalled();
  });

  it('关闭后重开表单已重置（不残留上次输入）', async () => {
    // 带开关的宿主：模拟真实使用中关闭后再打开
    function Harness() {
      const [open, setOpen] = useState(true);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            打开
          </button>
          <ChangePasswordModal open={open} onClose={() => setOpen(false)} />
        </>
      );
    }
    render(
      <MemoryRouter>
        <CampusProvider>
          <AuthProvider>
            <LoginModalProvider>
              <Harness />
            </LoginModalProvider>
          </AuthProvider>
        </CampusProvider>
      </MemoryRouter>,
    );
    await userEvent.type(screen.getByPlaceholderText('请输入旧密码'), 'abc12345');
    // antd 按钮两个汉字间有自动空格
    await userEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    await userEvent.click(screen.getByRole('button', { name: '打开' }));
    expect(await screen.findByPlaceholderText('请输入旧密码')).toHaveValue('');
  });
});
