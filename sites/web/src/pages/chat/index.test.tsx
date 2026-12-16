// AI 对话页测试：游客发送走就地登录后继续、流式上屏与 done、协议层 error 原地重试、
// 主动停止、断线半截重生成、会话 ID 延续、pending 思考态、Enter/Shift+Enter/IME 发送规则、
// 会话重命名（内联编辑）与删除（二次确认、删除当前会话回初始态、失败路径）
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CampusProvider } from '@smart-campus-map/web-ui';
import { AuthProvider } from '@/contexts/auth-context';
import { LoginModalProvider } from '@/contexts/login-modal-context';
import { USER_ROLE } from '@/enums/auth';
import { chatStream, deleteSession, getMessages, getSessions, renameSession } from '@/services/ai';
import { login as loginApi } from '@/services/auth';
import { ApiError } from '@/services/core/request';
import type { AiMessage } from '@/types/ai';
import type { AuthUser } from '@/types/auth';
import { ChatPage } from './index';
import styles from './index.module.scss';

vi.mock('@/services/ai', () => ({
  chatStream: vi.fn(),
  getSessions: vi.fn(),
  getMessages: vi.fn(),
  renameSession: vi.fn(),
  deleteSession: vi.fn(),
}));

vi.mock('@/services/auth', () => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
  changePassword: vi.fn(),
}));

const mockUser: AuthUser = {
  id: '1',
  username: 'tester',
  nickname: '测试者',
  avatarUrl: '',
  bio: '',
  role: USER_ROLE.USER,
  status: 1,
};

type StreamHandlers = Parameters<typeof chatStream>[1];

function renderChatPage(loggedIn = false) {
  if (loggedIn) {
    localStorage.setItem('campus:web:token', 'token-1');
    localStorage.setItem('campus:web:user', JSON.stringify(mockUser));
  }
  return render(
    <MemoryRouter>
      <CampusProvider>
        <AuthProvider>
          <LoginModalProvider>
            <ChatPage />
          </LoginModalProvider>
        </AuthProvider>
      </CampusProvider>
    </MemoryRouter>,
  );
}

/** 输入框输入并回车发送 */
async function typeAndSend(text: string) {
  await userEvent.type(screen.getByPlaceholderText(/输入你的问题/), `${text}{Enter}`);
}

/** 消息流滚动容器 */
function getMessageList(container: HTMLElement) {
  const el = container.querySelector<HTMLElement>(`.${styles.messages}`);
  if (!el) {
    throw new Error('消息流滚动容器未渲染');
  }
  return el;
}

/** 注入 jsdom 缺失的滚动几何（无布局引擎，scrollHeight/clientHeight 恒为 0） */
function mockScrollMetrics(el: HTMLElement, scrollHeight: number, clientHeight: number) {
  Object.defineProperty(el, 'scrollHeight', { configurable: true, value: scrollHeight });
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: clientHeight });
}

describe('ChatPage', () => {
  beforeEach(() => {
    vi.mocked(chatStream).mockReset();
    vi.mocked(loginApi).mockReset();
    vi.mocked(getSessions).mockReset().mockResolvedValue([]);
    vi.mocked(getMessages).mockReset();
    vi.mocked(renameSession).mockReset();
    vi.mocked(deleteSession).mockReset();
  });

  afterEach(() => {
    // 恢复 Date.now 等 spy，避免断言中途失败时泄漏到后续用例
    vi.restoreAllMocks();
  });

  it('首进展示欢迎卡，点击快捷问题 chip 直接发送后欢迎卡消失', async () => {
    renderChatPage(true);
    expect(screen.getByText('你好，我是校园 AI 助手')).toBeInTheDocument();
    expect(screen.getByText('问我校园场所、食堂、办事等大小事')).toBeInTheDocument();

    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await userEvent.click(screen.getByRole('button', { name: '今天食堂有什么推荐？' }));

    expect(chatStream).toHaveBeenCalledWith(
      { sessionId: undefined, message: '今天食堂有什么推荐？' },
      expect.anything(),
      expect.anything(),
    );
    expect(screen.queryByText('你好，我是校园 AI 助手')).not.toBeInTheDocument();
  });

  it('对话中快捷问题 chips 常驻，流式期间禁点', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async () => new Promise(() => {}));
    await userEvent.click(screen.getByRole('button', { name: '图书馆几点关门？' }));
    // 欢迎卡消失后 chips 移至输入区上方常驻，流式期间全部禁用
    expect(await screen.findByRole('button', { name: '校园网怎么连接？' })).toBeDisabled();
  });

  it('游客发送先弹登录弹窗，就地登录成功后继续发送', async () => {
    renderChatPage();
    await typeAndSend('图书馆几点关门');
    expect(chatStream).not.toHaveBeenCalled();
    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();

    vi.mocked(loginApi).mockResolvedValueOnce({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await userEvent.type(screen.getByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'test1234a');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    expect(await screen.findByText('图书馆几点关门')).toBeInTheDocument();
    expect(chatStream).toHaveBeenCalledWith(
      { sessionId: undefined, message: '图书馆几点关门' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('游客在欢迎卡点击快捷问题 chip，就地登录成功后自动续发该问题', async () => {
    renderChatPage();
    await userEvent.click(screen.getByRole('button', { name: '失物招领处在哪里？' }));
    expect(chatStream).not.toHaveBeenCalled();
    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();

    vi.mocked(loginApi).mockResolvedValueOnce({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await userEvent.type(screen.getByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'test1234a');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    // 续发后欢迎卡消失，chip 所点问题作为首条消息进入流式链路
    expect(chatStream).toHaveBeenCalledWith(
      { sessionId: undefined, message: '失物招领处在哪里？' },
      expect.anything(),
      expect.anything(),
    );
    expect(screen.queryByText('你好，我是校园 AI 助手')).not.toBeInTheDocument();
  });

  it('登录用户发送：用户气泡立即上屏，delta 逐字拼接，done 后延续会话 ID', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('图书馆');
      handlers.onDelta('22 点关门');
      handlers.onDone?.('8');
    });
    await typeAndSend('图书馆几点关门');

    expect(screen.getByText('图书馆几点关门')).toBeInTheDocument();
    expect(await screen.findByText('图书馆22 点关门')).toBeInTheDocument();

    // done 下发会话 ID 后，下一轮发送带上它延续上下文
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await typeAndSend('周末也开放吗');
    expect(chatStream).toHaveBeenLastCalledWith(
      { sessionId: '8', message: '周末也开放吗' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('流内 error：气泡提示暂不可用，点击重试原地重发且不新增用户消息', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onError?.(new ApiError(-1, '上游失败'));
    });
    await typeAndSend('图书馆几点关门');

    expect(await screen.findByText('AI 助手暂时不可用，请稍后再试')).toBeInTheDocument();

    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('22 点');
      handlers.onDone?.('8');
    });
    await userEvent.click(screen.getByRole('button', { name: '点击重试' }));

    expect(await screen.findByText('22 点')).toBeInTheDocument();
    expect(chatStream).toHaveBeenCalledTimes(2);
    // 用户消息仍只有一条（原地重试）
    expect(screen.getAllByText('图书馆几点关门')).toHaveLength(1);
  });

  it('流式中点击停止：保留半截内容并提示已停止生成', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(
      async (_params, handlers: StreamHandlers, signal) => {
        handlers.onDelta('半截回答');
        await new Promise((resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new DOMException(' aborted', 'AbortError')));
        });
      },
    );
    await typeAndSend('图书馆几点关门');
    expect(await screen.findByText('半截回答')).toBeInTheDocument();

    // antd 按钮两个汉字自动插空格，可访问名带空白
    await userEvent.click(screen.getByRole('button', { name: /停\s*止/ }));
    expect(await screen.findByText('已停止生成')).toBeInTheDocument();
    expect(screen.getByText('半截回答')).toBeInTheDocument();
  });

  it('流结束但无 done：保留半截内容，提示回答中断可重新生成', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('半截回答');
    });
    await typeAndSend('图书馆几点关门');

    expect(await screen.findByText('回答中断，内容可能不完整')).toBeInTheDocument();
    expect(screen.getByText('半截回答')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '重新生成' })).toBeInTheDocument();
  });

  it('流颗粒无收地结束（无 delta 无 done）：按失败处理，提示暂不可用并可重试', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async () => {});
    await typeAndSend('图书馆几点关门');

    expect(await screen.findByText('AI 助手暂时不可用，请稍后再试')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '点击重试' })).toBeInTheDocument();
  });

  it('助手消息按 Markdown 白名单渲染：标题、加粗、斜体、列表、链接、代码块', async () => {
    const { container } = renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta(
        '# 办证指南\n\n**注意**：*先预约*\n- 带学生证\n- 到教务处\n\n1. 线上申请\n2. 现场领取\n\n[办事大厅](https://hall.example.com)\n\n```\nGET /api\n```',
      );
      handlers.onDone?.('8');
    });
    await typeAndSend('怎么办借书证');

    expect(await screen.findByText('办证指南', { selector: 'h1' })).toBeInTheDocument();
    expect(screen.getByText('注意', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByText('先预约', { selector: 'em' })).toBeInTheDocument();
    expect(screen.getByText('带学生证', { selector: 'ul li' })).toBeInTheDocument();
    expect(screen.getByText('线上申请', { selector: 'ol li' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '办事大厅' })).toHaveAttribute(
      'href',
      'https://hall.example.com',
    );
    expect(container.querySelector('pre code')).toHaveTextContent('GET /api');
  });

  it('白名单外的 HTML 一律转义（XSS 防护），不产生真实元素', async () => {
    const { container } = renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('<script>alert(1)</script><img src=x onerror=alert(1)>');
      handlers.onDone?.('8');
    });
    await typeAndSend('试试注入');

    expect(await screen.findByText(/<script>alert\(1\)<\/script>/)).toBeInTheDocument();
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
  });

  it('流式期间助手消息末尾显示打字光标，done 后消失', async () => {
    renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    let resolveStream!: () => void;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
    });
    await typeAndSend('图书馆几点关门');

    await act(async () => {
      handlersRef!.onDelta('22 点');
    });
    expect(screen.getByTestId('typing-cursor')).toBeInTheDocument();

    await act(async () => {
      handlersRef!.onDone?.('8');
      resolveStream();
    });
    expect(screen.queryByTestId('typing-cursor')).not.toBeInTheDocument();
  });

  it('用户消息保持纯文本，Markdown 语法原样显示', async () => {
    const { container } = renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await typeAndSend('**加粗** 不是加粗');

    expect(screen.getByText('**加粗** 不是加粗')).toBeInTheDocument();
    expect(container.querySelector('strong')).toBeNull();
  });

  it('登录用户展示历史会话列表，点击加载完整历史消息', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    vi.mocked(getMessages).mockResolvedValueOnce([
      { id: '1', role: 'user', content: '图书馆几点关门？', createdAt: '2026-12-01T10:00:00Z' },
      { id: '2', role: 'assistant', content: '22 点关门', createdAt: '2026-12-01T10:00:01Z' },
    ]);
    await userEvent.click(screen.getByText('图书馆开放时间'));

    // 历史消息以 done 态上屏（用户提问文案与常驻 chip 重复，只断言助手回复）
    expect(getMessages).toHaveBeenCalledWith('8');
    expect(await screen.findByText('22 点关门')).toBeInTheDocument();

    // 历史会话内继续提问，带上该会话 ID
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await typeAndSend('周末也开放吗');
    expect(chatStream).toHaveBeenLastCalledWith(
      { sessionId: '8', message: '周末也开放吗' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('点击新对话清空消息回到欢迎卡', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('22 点');
      handlers.onDone?.('8');
    });
    await typeAndSend('图书馆几点关门');
    expect(await screen.findByText('22 点')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /新对话/ }));
    expect(screen.getByText('你好，我是校园 AI 助手')).toBeInTheDocument();
    expect(screen.queryByText('22 点')).not.toBeInTheDocument();

    // 新对话首轮不带会话 ID
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('9');
    });
    await typeAndSend('校医院几点上班');
    expect(chatStream).toHaveBeenLastCalledWith(
      { sessionId: undefined, message: '校医院几点上班' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('发送后助手气泡先显示正在思考，收到首个 delta 后转为逐字渲染', async () => {
    renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    let resolveStream!: () => void;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
    });
    await typeAndSend('图书馆几点关门');

    expect(await screen.findByText(/正在思考/)).toBeInTheDocument();

    await act(async () => {
      handlersRef!.onDelta('22 点关门');
    });
    expect(screen.queryByText(/正在思考/)).not.toBeInTheDocument();
    expect(screen.getByText('22 点关门')).toBeInTheDocument();

    await act(async () => {
      handlersRef!.onDone?.('8');
      resolveStream();
    });
  });

  it('Shift+Enter 插入换行不发送，Enter 发送完整多行内容', async () => {
    renderChatPage(true);
    const textarea = screen.getByPlaceholderText(/输入你的问题/);
    await userEvent.type(textarea, '第一行{Shift>}{Enter}{/Shift}第二行');

    expect(chatStream).not.toHaveBeenCalled();
    expect(textarea).toHaveValue('第一行\n第二行');

    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await userEvent.type(textarea, '{Enter}');
    expect(chatStream).toHaveBeenCalledWith(
      { sessionId: undefined, message: '第一行\n第二行' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('IME 组合期间 Enter 不发送，组合结束后 Enter 正常发送', async () => {
    renderChatPage(true);
    const textarea = screen.getByPlaceholderText(/输入你的问题/);
    await userEvent.click(textarea);
    await userEvent.keyboard('tushuguan');

    fireEvent.compositionStart(textarea);
    await userEvent.keyboard('{Enter}');
    expect(chatStream).not.toHaveBeenCalled();

    fireEvent.compositionEnd(textarea);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('8');
    });
    await userEvent.keyboard('{Enter}');
    expect(chatStream).toHaveBeenCalledWith(
      { sessionId: undefined, message: 'tushuguan' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('游客不展示会话侧栏，也不拉取会话列表', () => {
    renderChatPage();
    // 游客可正常停留浏览：欢迎卡与快捷问题照常渲染
    expect(screen.getByText('你好，我是校园 AI 助手')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '图书馆几点关门？' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /新对话/ })).not.toBeInTheDocument();
    expect(getSessions).not.toHaveBeenCalled();
  });

  it('相对时间：7 天内显示「N 天前」，满 7 天起显示 YYYY-MM-DD', async () => {
    // 用本地时区构造时间，避免断言依赖测试环境时区（spy 由 afterEach 统一恢复）
    vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 11, 15, 12).getTime());
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '1',
        title: '三天前的会话',
        createdAt: '2026-12-12T12:00:00Z',
        updatedAt: new Date(2026, 11, 12, 12).toISOString(),
      },
      {
        id: '2',
        title: '整七天前的会话',
        createdAt: '2026-12-08T12:00:00Z',
        updatedAt: new Date(2026, 11, 8, 12).toISOString(),
      },
      {
        id: '3',
        title: '半月前的会话',
        createdAt: '2026-12-01T12:00:00Z',
        updatedAt: new Date(2026, 11, 1, 12).toISOString(),
      },
    ]);
    renderChatPage(true);

    expect(await screen.findByText('3 天前')).toBeInTheDocument();
    expect(screen.getByText('2026-12-08')).toBeInTheDocument();
    expect(screen.getByText('2026-12-01')).toBeInTheDocument();
  });

  it('流式期间禁止切换会话与新建对话', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async () => new Promise(() => {}));
    await typeAndSend('图书馆几点关门');

    expect(screen.getByRole('button', { name: /新对话/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /图书馆开放时间/ })).toBeDisabled();
  });

  it('当前会话高亮（aria-current），新对话后取消高亮', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    const item = await screen.findByRole('button', { name: /图书馆开放时间/ });
    expect(item).not.toHaveAttribute('aria-current');

    vi.mocked(getMessages).mockResolvedValueOnce([]);
    await userEvent.click(item);
    expect(item).toHaveAttribute('aria-current', 'true');

    await userEvent.click(screen.getByRole('button', { name: /新对话/ }));
    expect(item).not.toHaveAttribute('aria-current');
  });

  it('会话「···」菜单重命名：标题转内联编辑，回车确认后调接口并更新列表标题', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '重命名' }));

    // 标题转为内联编辑输入框，预填原标题
    const input = await screen.findByDisplayValue('图书馆开放时间');
    vi.mocked(renameSession).mockResolvedValue(undefined);
    await userEvent.clear(input);
    await userEvent.type(input, '图书馆咨询{Enter}');

    expect(renameSession).toHaveBeenCalledWith('8', '图书馆咨询');
    expect(await screen.findByText('图书馆咨询')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('图书馆咨询')).not.toBeInTheDocument();
  });

  it('删除会话需二次确认，确认后调接口并从列表移除', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '删除' }));
    expect(await screen.findByText('确定删除「图书馆开放时间」吗？删除后不可恢复。')).toBeInTheDocument();

    vi.mocked(deleteSession).mockResolvedValue(undefined);
    await userEvent.click(screen.getByRole('button', { name: /删\s*除/ }));

    expect(deleteSession).toHaveBeenCalledWith('8');
    expect(await screen.findByText('暂无历史对话')).toBeInTheDocument();
    expect(screen.queryByText('图书馆开放时间')).not.toBeInTheDocument();
  });

  it('删除二次确认中取消：不调接口，列表保持原样', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '删除' }));
    expect(await screen.findByText('确定删除「图书馆开放时间」吗？删除后不可恢复。')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /取\s*消/ }));

    expect(deleteSession).not.toHaveBeenCalled();
    expect(screen.getByText('图书馆开放时间')).toBeInTheDocument();
  });

  it('删除当前会话：对话区清空回到欢迎卡，后续发送不携带旧会话 ID', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    // 打开历史会话，使其成为当前会话
    vi.mocked(getMessages).mockResolvedValueOnce([
      { id: '1', role: 'user', content: '图书馆几点关门？', createdAt: '2026-12-01T10:00:00Z' },
      { id: '2', role: 'assistant', content: '22 点关门', createdAt: '2026-12-01T10:00:01Z' },
    ]);
    await userEvent.click(screen.getByText('图书馆开放时间'));
    expect(await screen.findByText('22 点关门')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '删除' }));
    vi.mocked(deleteSession).mockResolvedValue(undefined);
    await userEvent.click(await screen.findByRole('button', { name: /删\s*除/ }));

    // 对话区回到初始状态
    expect(await screen.findByText('你好，我是校园 AI 助手')).toBeInTheDocument();
    expect(screen.queryByText('22 点关门')).not.toBeInTheDocument();

    // 后续发送按新对话处理，不携带已删除的会话 ID
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDone?.('9');
    });
    await typeAndSend('校医院几点上班');
    expect(chatStream).toHaveBeenLastCalledWith(
      { sessionId: undefined, message: '校医院几点上班' },
      expect.anything(),
      expect.anything(),
    );
  });

  it('重命名编辑中 Esc 取消：不调接口，标题保持原样', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '重命名' }));
    const input = await screen.findByDisplayValue('图书馆开放时间');
    await userEvent.type(input, '任意修改{Escape}');

    expect(renameSession).not.toHaveBeenCalled();
    expect(screen.getByText('图书馆开放时间')).toBeInTheDocument();
  });

  it('重命名接口失败：列表标题保持原样，编辑态保留可重试', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '重命名' }));
    const input = await screen.findByDisplayValue('图书馆开放时间');
    vi.mocked(renameSession).mockRejectedValue(new ApiError(-1, '网络异常，请检查网络后重试'));
    await userEvent.clear(input);
    await userEvent.type(input, '图书馆咨询{Enter}');

    expect(renameSession).toHaveBeenCalledWith('8', '图书馆咨询');
    // 标题未被修改，且仍停留在编辑态（输入框保留用户输入）
    expect(screen.queryByText('图书馆咨询')).not.toBeInTheDocument();
    expect(await screen.findByDisplayValue('图书馆咨询')).toBeInTheDocument();
  });

  it('删除接口失败：列表项保留，对话区不受影响', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '会话操作' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: '删除' }));
    vi.mocked(deleteSession).mockRejectedValue(new ApiError(-1, '网络异常，请检查网络后重试'));
    await userEvent.click(await screen.findByRole('button', { name: /删\s*除/ }));

    expect(deleteSession).toHaveBeenCalledWith('8');
    expect(screen.getByText('图书馆开放时间')).toBeInTheDocument();
  });

  it('贴底时流式内容增长自动滚底跟随输出', async () => {
    const { container } = renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise(() => {});
    });
    await typeAndSend('图书馆几点关门');
    const list = getMessageList(container);

    mockScrollMetrics(list, 1000, 400);
    await act(async () => {
      handlersRef!.onDelta('前半截');
    });
    expect(list.scrollTop).toBe(1000);

    // 内容继续增长，仍贴底跟随
    mockScrollMetrics(list, 1600, 400);
    await act(async () => {
      handlersRef!.onDelta('后半截');
    });
    expect(list.scrollTop).toBe(1600);
  });

  it('用户上翻后暂停跟随，流式内容增长不再改变滚动位置', async () => {
    const { container } = renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise(() => {});
    });
    await typeAndSend('图书馆几点关门');
    const list = getMessageList(container);
    mockScrollMetrics(list, 1000, 400);
    await act(async () => {
      handlersRef!.onDelta('前半截');
    });
    expect(list.scrollTop).toBe(1000);

    // 用户上翻查看历史（触发 scroll 事件）
    list.scrollTop = 200;
    fireEvent.scroll(list);

    mockScrollMetrics(list, 1600, 400);
    await act(async () => {
      handlersRef!.onDelta('后半截');
    });
    expect(list.scrollTop).toBe(200);
  });

  it('上翻后回到底部，恢复自动跟随', async () => {
    const { container } = renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise(() => {});
    });
    await typeAndSend('图书馆几点关门');
    const list = getMessageList(container);
    mockScrollMetrics(list, 1000, 400);
    await act(async () => {
      handlersRef!.onDelta('前半截');
    });

    // 用户上翻，内容增长不再跟随
    list.scrollTop = 200;
    fireEvent.scroll(list);
    mockScrollMetrics(list, 1600, 400);
    await act(async () => {
      handlersRef!.onDelta('后半截');
    });
    expect(list.scrollTop).toBe(200);

    // 用户回到底部，恢复跟随
    list.scrollTop = 1200;
    fireEvent.scroll(list);
    mockScrollMetrics(list, 2000, 400);
    await act(async () => {
      handlersRef!.onDelta('第三段');
    });
    expect(list.scrollTop).toBe(2000);
  });

  it('上翻暂停跟随后发送新消息，重置为跟随并滚到底部', async () => {
    const { container } = renderChatPage(true);
    let handlersRef: StreamHandlers | null = null;
    let resolveStream!: () => void;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
    });
    await typeAndSend('图书馆几点关门');
    const list = getMessageList(container);
    mockScrollMetrics(list, 1000, 400);
    await act(async () => {
      handlersRef!.onDelta('22 点关门');
    });
    expect(list.scrollTop).toBe(1000);

    // 用户上翻后结束本轮流式
    list.scrollTop = 200;
    fireEvent.scroll(list);
    await act(async () => {
      handlersRef!.onDone?.('8');
      resolveStream();
    });

    vi.mocked(chatStream).mockImplementationOnce(async () => new Promise(() => {}));
    await typeAndSend('周末也开放吗');
    expect(list.scrollTop).toBe(1000);
  });

  it('上翻暂停跟随后切换到条数持平的历史会话，恢复跟随并滚到底部', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '9',
        title: '图书馆开放时间',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
    ]);
    const { container } = renderChatPage(true);
    expect(await screen.findByText('图书馆开放时间')).toBeInTheDocument();

    let handlersRef: StreamHandlers | null = null;
    let resolveStream!: () => void;
    vi.mocked(chatStream).mockImplementationOnce((_params, handlers: StreamHandlers) => {
      handlersRef = handlers;
      return new Promise<void>((resolve) => {
        resolveStream = resolve;
      });
    });
    await typeAndSend('图书馆几点关门');
    const list = getMessageList(container);
    mockScrollMetrics(list, 1000, 400);
    await act(async () => {
      handlersRef!.onDelta('前半截');
    });

    // 用户上翻暂停跟随，随后本轮流式结束（2 条消息在屏）
    list.scrollTop = 200;
    fireEvent.scroll(list);
    await act(async () => {
      handlersRef!.onDone?.('8');
      resolveStream();
    });
    mockScrollMetrics(list, 1600, 400);

    // 切换到条数持平的历史会话：消息被整体替换但不触发 scroll 事件
    vi.mocked(getMessages).mockResolvedValueOnce([
      { id: '1', role: 'user', content: '操场怎么走？', createdAt: '2026-12-01T10:00:00Z' },
      { id: '2', role: 'assistant', content: '从东门进', createdAt: '2026-12-01T10:00:01Z' },
    ]);
    await userEvent.click(screen.getByText('图书馆开放时间'));

    expect(await screen.findByText('从东门进')).toBeInTheDocument();
    expect(list.scrollTop).toBe(1600);
  });

  it('重试时登录态已失效：不直接重发，就地登录成功后继续重试', async () => {
    renderChatPage(true);
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onError?.(new ApiError(-1, '上游失败'));
    });
    await typeAndSend('图书馆几点关门');
    expect(await screen.findByText('AI 助手暂时不可用，请稍后再试')).toBeInTheDocument();

    // 流式途中登录态失效（token 已清除），点击重试不再绕过游客判定
    localStorage.removeItem('campus:web:token');
    await userEvent.click(screen.getByRole('button', { name: '点击重试' }));
    expect(chatStream).toHaveBeenCalledTimes(1);
    expect(await screen.findByText('登录后可发送消息')).toBeInTheDocument();

    // 就地登录成功后自动继续重试，不新增用户消息
    vi.mocked(loginApi).mockResolvedValueOnce({
      accessToken: 'token-1',
      tokenType: 'Bearer',
      expiresIn: 3600,
      user: mockUser,
    });
    vi.mocked(chatStream).mockImplementationOnce(async (_params, handlers: StreamHandlers) => {
      handlers.onDelta('22 点');
      handlers.onDone?.('8');
    });
    await userEvent.type(screen.getByPlaceholderText('请输入用户名'), 'tester');
    await userEvent.type(screen.getByPlaceholderText('请输入密码'), 'test1234a');
    await userEvent.click(screen.getByRole('button', { name: /登\s*录/ }));

    expect(await screen.findByText('22 点')).toBeInTheDocument();
    expect(chatStream).toHaveBeenCalledTimes(2);
    expect(screen.getAllByText('图书馆几点关门')).toHaveLength(1);
  });

  it('历史会话加载未完成时再点其他会话被忽略，加载完成后恢复可点', async () => {
    vi.mocked(getSessions).mockResolvedValue([
      {
        id: '8',
        title: '会话甲',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
      },
      {
        id: '9',
        title: '会话乙',
        createdAt: '2026-12-02T10:00:00Z',
        updatedAt: '2026-12-02T10:00:00Z',
      },
    ]);
    renderChatPage(true);
    expect(await screen.findByText('会话甲')).toBeInTheDocument();

    // 第一次加载挂起期间点击第二个会话：忽略新点击，防后 resolve 者覆盖先点击者
    let resolveFirst!: (messages: AiMessage[]) => void;
    vi.mocked(getMessages).mockImplementationOnce(
      () =>
        new Promise<AiMessage[]>((resolve) => {
          resolveFirst = resolve;
        }),
    );
    await userEvent.click(screen.getByText('会话甲'));
    await userEvent.click(screen.getByText('会话乙'));
    expect(getMessages).toHaveBeenCalledTimes(1);

    resolveFirst([
      { id: '1', role: 'assistant', content: '甲的回答', createdAt: '2026-12-01T10:00:01Z' },
    ]);
    expect(await screen.findByText('甲的回答')).toBeInTheDocument();

    // 加载完成后守卫释放，可以正常切换
    vi.mocked(getMessages).mockResolvedValueOnce([
      { id: '2', role: 'assistant', content: '乙的回答', createdAt: '2026-12-02T10:00:01Z' },
    ]);
    await userEvent.click(screen.getByText('会话乙'));
    expect(await screen.findByText('乙的回答')).toBeInTheDocument();
    expect(getMessages).toHaveBeenCalledTimes(2);
  });
});
