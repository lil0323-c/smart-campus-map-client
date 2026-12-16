// AI 对话接口单测：mock core/request 底座，验证接口函数的请求方法、路径与载荷
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./core/request', () => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  del: vi.fn(),
}));

import { del, patch } from './core/request';
import { deleteSession, renameSession } from './ai';

describe('AI 会话管理接口', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renameSession：PATCH /ai/sessions/{id}，载荷为 { title }', async () => {
    vi.mocked(patch).mockResolvedValue(undefined);

    await renameSession('8', '报到流程咨询');

    expect(patch).toHaveBeenCalledWith('/ai/sessions/8', { title: '报到流程咨询' });
  });

  it('deleteSession：DELETE /ai/sessions/{id}，无载荷', async () => {
    vi.mocked(del).mockResolvedValue(undefined);

    await deleteSession('8');

    expect(del).toHaveBeenCalledWith('/ai/sessions/8');
  });
});
