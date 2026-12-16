// AI 对话页：左侧会话历史侧栏（仅登录用户）+ 右侧聊天区（内容限宽居中）。
// 首进为欢迎卡（含快捷问题 chips），对话中 chips 常驻输入区上方；首轮 done 事件下发会话 ID 后延续上下文。
// 发送只由用户事件触发（不在 effect 中发请求）；游客发送经登录弹窗就地登录后继续（页面内操作不跳页）
import { useCallback, useEffect, useRef, useState } from 'react';
import { AI_MESSAGE_ROLE } from '@/enums/ai';
import { useAuth } from '@/hooks/use-auth';
import { useLoginModal } from '@/hooks/use-login-modal';
import { chatStream, deleteSession, getMessages, getSessions, renameSession } from '@/services/ai';
import { getToken } from '@/services/core/request';
import type { AiSession } from '@/types/ai';
import { ChatInput } from './chat-input';
import { ChatMessageList } from './chat-message-list';
import { QuickQuestionChips } from './quick-question-chips';
import { SessionSidebar } from './session-sidebar';
import { WelcomeCard } from './welcome-card';
import styles from './index.module.scss';
import type { ChatMessageItem } from './types';

export function ChatPage() {
  const { user } = useAuth();
  const { openLoginModal } = useLoginModal();
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [sessionId, setSessionId] = useState<string>();
  const [sessions, setSessions] = useState<AiSession[]>([]);
  const [streaming, setStreaming] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  // 历史会话加载 in-flight 守卫（openSession 竞态用）
  const sessionLoadingRef = useRef(false);

  // 卸载时中止未完成的流
  useEffect(() => () => abortRef.current?.abort(), []);

  /** 拉取会话列表（失败提示由 request 层统一弹出，列表保持旧值） */
  const loadSessions = useCallback(async () => {
    try {
      setSessions(await getSessions());
    } catch {
      // 列表刷新失败不打断当前对话
    }
  }, []);

  // 会话历史是登录态数据：登录后加载，退出后清空
  useEffect(() => {
    if (user) {
      void loadSessions();
    } else {
      setSessions([]);
    }
  }, [user, loadSessions]);

  /** 发起一轮流式问答，回答就地写入 assistantId 对应的消息 */
  const streamAnswer = useCallback(async (assistantId: string, question: string, currentSessionId?: string) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    let received = false;
    let settled = false;
    const patchMessage = (updater: (m: ChatMessageItem) => ChatMessageItem) =>
      setMessages((prev) => prev.map((m) => (m.id === assistantId ? updater(m) : m)));
    try {
      await chatStream(
        { sessionId: currentSessionId, message: question },
        {
          onDelta: (delta) => {
            received = true;
            patchMessage((m) => ({ ...m, status: 'streaming', content: m.content + delta }));
          },
          onDone: (nextSessionId) => {
            settled = true;
            if (!currentSessionId) {
              setSessionId(nextSessionId);
            }
            patchMessage((m) => ({ ...m, status: 'done' }));
            // 会话标题/最近活跃由后端维护，每轮完成后刷新侧栏列表
            void loadSessions();
          },
          onError: () => {
            settled = true;
            patchMessage((m) => ({ ...m, status: 'error' }));
          },
        },
        controller.signal,
      );
      // 流结束但无 done/error：连接被截断。有半截内容按断线保留，颗粒无收按失败处理
      if (!settled && !controller.signal.aborted) {
        patchMessage((m) => ({ ...m, status: received ? 'interrupted' : 'error' }));
      }
    } catch {
      // HTTP 层失败（401 已尽力静默刷新）：未授权出口已向用户解释，这里只落气泡状态
      if (!controller.signal.aborted) {
        patchMessage((m) => ({ ...m, status: 'error' }));
      }
    } finally {
      if (controller.signal.aborted) {
        patchMessage((m) => (m.status === 'done' ? m : { ...m, status: 'aborted' }));
      }
      abortRef.current = null;
      setStreaming(false);
    }
  }, [loadSessions]);

  const send = useCallback(
    (raw: string) => {
      const question = raw.trim();
      if (!question || abortRef.current) {
        return;
      }
      // 游客判定读 token 而非 user state：就地登录成功的 onSuccess 回调里 user 还是旧闭包值，
      // 而 token 在登录流程中已同步写入（与 401 出口的 hadSession 判定同口径）
      if (!getToken()) {
        openLoginModal({ message: '登录后可发送消息', onSuccess: () => send(question) });
        return;
      }
      const assistantId = crypto.randomUUID();
      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: AI_MESSAGE_ROLE.USER, content: question, status: 'done' },
        { id: assistantId, role: AI_MESSAGE_ROLE.ASSISTANT, content: '', status: 'pending' },
      ]);
      void streamAnswer(assistantId, question, sessionId);
    },
    [openLoginModal, streamAnswer, sessionId],
  );

  /** 原地重试：复位原助手消息后取其前一条用户消息重发，不新增消息 */
  const retry = (assistantId: string) => {
    if (abortRef.current) {
      return;
    }
    const index = messages.findIndex((m) => m.id === assistantId);
    const question =
      index > 0 && messages[index - 1].role === AI_MESSAGE_ROLE.USER
        ? messages[index - 1].content
        : null;
    if (!question) {
      return;
    }
    // 与 send 同口径的游客判定：登录态可能在流式途中失效，无 token 时就地登录后继续重试
    if (!getToken()) {
      openLoginModal({ message: '登录后可发送消息', onSuccess: () => retry(assistantId) });
      return;
    }
    setMessages((prev) =>
      prev.map((m) => (m.id === assistantId ? { ...m, content: '', status: 'pending' } : m)),
    );
    void streamAnswer(assistantId, question, sessionId);
  };

  const stop = () => abortRef.current?.abort();

  /** 加载历史会话：消息全部以 done 态上屏，后续提问在该会话内延续 */
  const openSession = async (session: AiSession) => {
    // 加载期间的重复/连点直接忽略：两次加载竞态时后 resolve 者会覆盖先点击的会话
    if (abortRef.current || sessionLoadingRef.current || session.id === sessionId) {
      return;
    }
    sessionLoadingRef.current = true;
    try {
      const history = await getMessages(session.id);
      setSessionId(session.id);
      setMessages(
        history.map((m) => ({
          id: `srv-${m.id}`,
          role: m.role,
          content: m.content,
          status: 'done',
        })),
      );
    } catch {
      // 加载失败提示由 request 层统一弹出，当前对话不受影响
    } finally {
      sessionLoadingRef.current = false;
    }
  };

  /** 新对话：清空消息回到欢迎卡，会话 ID 待首轮 done 下发 */
  const newChat = () => {
    if (abortRef.current) {
      return;
    }
    setMessages([]);
    setSessionId(undefined);
  };

  /** 重命名会话：成功后更新列表标题；失败提示由 request 层统一弹出，列表保持旧值 */
  const rename = async (session: AiSession, title: string): Promise<boolean> => {
    try {
      await renameSession(session.id, title);
    } catch {
      return false;
    }
    setSessions((prev) => prev.map((s) => (s.id === session.id ? { ...s, title } : s)));
    return true;
  };

  /** 删除会话：成功后从列表移除；删除的是当前会话时对话区回到初始状态 */
  const removeSession = async (session: AiSession) => {
    try {
      await deleteSession(session.id);
    } catch {
      // 失败提示由 request 层统一弹出，列表与对话区保持原样
      return;
    }
    setSessions((prev) => prev.filter((s) => s.id !== session.id));
    if (session.id === sessionId) {
      setMessages([]);
      setSessionId(undefined);
    }
  };

  return (
    <div className={styles.page}>
      {user && (
        <SessionSidebar
          sessions={sessions}
          activeId={sessionId}
          disabled={streaming}
          onSelect={openSession}
          onCreate={newChat}
          onRename={rename}
          onDelete={removeSession}
        />
      )}
      <section className={styles.chat}>
        {messages.length === 0 ? (
          <WelcomeCard onPick={send} />
        ) : (
          <>
            <ChatMessageList messages={messages} onRetry={retry} />
            <QuickQuestionChips variant="inline" disabled={streaming} onPick={send} />
          </>
        )}
        <ChatInput streaming={streaming} onSend={send} onStop={stop} />
      </section>
    </div>
  );
}
