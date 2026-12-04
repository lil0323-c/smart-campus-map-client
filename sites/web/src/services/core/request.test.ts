// request 底座单测：mock axios 单实例并捕获响应拦截器，直接驱动验证
// 信封解包与 401 静默刷新（单飞、重放、防循环、失败兜底）
import { beforeEach, describe, expect, it, vi } from 'vitest';

type FulfilledHandler = (response: unknown) => unknown;
type RejectedHandler = (error: unknown) => Promise<unknown>;

// 捕获 axios 单实例与响应拦截器（request.ts 模块加载时注册）
const h = vi.hoisted(() => ({
  instance: undefined as unknown as ReturnType<typeof vi.fn>,
  onFulfilled: undefined as unknown as FulfilledHandler,
  onRejected: undefined as unknown as RejectedHandler,
}));

vi.mock('axios', () => ({
  default: {
    isCancel: () => false,
    create: () => {
      const instance = Object.assign(vi.fn(), {
        interceptors: {
          request: { use: vi.fn() },
          response: {
            use: vi.fn((onFulfilled: FulfilledHandler, onRejected: RejectedHandler) => {
              h.onFulfilled = onFulfilled;
              h.onRejected = onRejected;
            }),
          },
        },
        get: vi.fn(),
        post: vi.fn(),
      });
      h.instance = instance;
      return instance;
    },
  },
}));

import { ApiError, setErrorNotifier, setTokenRefresher, setUnauthorizedHandler } from './request';

describe('request 响应拦截', () => {
  beforeEach(() => {
    h.instance.mockClear();
    h.instance.mockResolvedValue('replayed');
  });

  /** 预置会话（有 token 才会触发 401 静默刷新） */
  function seedToken() {
    localStorage.setItem('campus:web:token', 'token-old');
  }

  it('信封解包：code 200 返回 data 本体', () => {
    const data = { a: 1 };
    expect(h.onFulfilled({ data: { code: 200, message: 'ok', data }, config: {} })).toEqual(data);
  });

  it('401 静默刷新：写入新 token 并重放原请求，不打扰用户', async () => {
    seedToken();
    const refresher = vi.fn().mockResolvedValue('token-new');
    const onUnauthorized = vi.fn();
    setTokenRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);

    const result = await h.onRejected({ response: { status: 401 }, config: { url: '/chat/stream' } });

    expect(refresher).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('campus:web:token')).toBe('token-new');
    // 重放原请求并带上防循环标记
    expect(h.instance).toHaveBeenCalledWith(
      expect.objectContaining({ url: '/chat/stream', skipAuthRefresh: true }),
    );
    expect(result).toBe('replayed');
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it('并发 401 共享同一次刷新（单飞）', async () => {
    seedToken();
    let release!: (token: string) => void;
    const refresher = vi.fn().mockImplementation(
      () =>
        new Promise<string>((resolve) => {
          release = resolve;
        }),
    );
    setTokenRefresher(refresher);

    const p1 = h.onRejected({ response: { status: 401 }, config: { url: '/a' } });
    const p2 = h.onRejected({ response: { status: 401 }, config: { url: '/b' } });
    // 两个 handler 同步进入 refreshAccessToken，第二个复用进行中的刷新
    expect(refresher).toHaveBeenCalledTimes(1);

    release('token-new');
    await expect(p1).resolves.toBe('replayed');
    await expect(p2).resolves.toBe('replayed');
    expect(localStorage.getItem('campus:web:token')).toBe('token-new');
  });

  it('游客 401（无 token）不尝试刷新，直接走未授权出口', async () => {
    const refresher = vi.fn();
    const onUnauthorized = vi.fn();
    setTokenRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);

    await expect(h.onRejected({ response: { status: 401 }, config: { url: '/x' } })).rejects.toBeInstanceOf(
      ApiError,
    );
    // 无会话时不白发刷新请求
    expect(refresher).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('刷新失败走未授权出口，原请求 reject ApiError 且不重放、不弹 Toast', async () => {
    seedToken();
    const refresher = vi.fn().mockRejectedValue(new Error('refresh token 失效'));
    const onUnauthorized = vi.fn();
    const notify = vi.fn();
    setTokenRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);
    setErrorNotifier(notify);

    await expect(h.onRejected({ response: { status: 401 }, config: { url: '/x' } })).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(h.instance).not.toHaveBeenCalled();
    // 401 由登录弹窗向用户解释，不再弹机器味儿的错误 Toast
    expect(notify).not.toHaveBeenCalled();
  });

  it('并发 401 刷新失败共享同一次刷新（refresher 只调一次）', async () => {
    seedToken();
    let failRefresh!: (error: Error) => void;
    const refresher = vi.fn().mockImplementation(
      () =>
        new Promise<string>((_, reject) => {
          failRefresh = reject;
        }),
    );
    setTokenRefresher(refresher);
    setUnauthorizedHandler(vi.fn());

    const p1 = h.onRejected({ response: { status: 401 }, config: { url: '/a' } });
    const p2 = h.onRejected({ response: { status: 401 }, config: { url: '/b' } });
    expect(refresher).toHaveBeenCalledTimes(1);

    failRefresh(new Error('refresh token 失效'));
    await expect(p1).rejects.toBeInstanceOf(ApiError);
    await expect(p2).rejects.toBeInstanceOf(ApiError);
    // 出口可能被每个请求各调一次（幂等），面向用户的去重在弹窗层收口
  });

  it('带 skipAuthRefresh 标记的请求 401 直接走未授权出口，不再刷新（防循环）', async () => {
    seedToken();
    const refresher = vi.fn();
    const onUnauthorized = vi.fn();
    setTokenRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);

    await expect(
      h.onRejected({ response: { status: 401 }, config: { url: '/auth/refresh', skipAuthRefresh: true } }),
    ).rejects.toBeInstanceOf(ApiError);
    expect(refresher).not.toHaveBeenCalled();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
  });

  it('非 401 错误不刷新：弹错误提示并 reject ApiError', async () => {
    seedToken();
    const refresher = vi.fn();
    const onUnauthorized = vi.fn();
    const notify = vi.fn();
    setTokenRefresher(refresher);
    setUnauthorizedHandler(onUnauthorized);
    setErrorNotifier(notify);

    await expect(h.onRejected({ response: { status: 500 }, config: {} })).rejects.toMatchObject({
      code: 500,
    });
    expect(refresher).not.toHaveBeenCalled();
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith('请求失败（500）');
  });
});
