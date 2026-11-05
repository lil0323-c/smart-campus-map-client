#!/usr/bin/env node
// 会话级「本回合有改动」标记的路径约定：mark-edit（写入）与 check-after-edit（读取/删除）
// 共用。flag 按 session_id 隔离——并行会话共用全局 flag 会互相删除，导致回合门禁被跳过。
// 两侧经本模块取路径，命名规则只此一处。
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function flagPath(sessionId, dir = tmpdir()) {
  const safe = String(sessionId ?? 'unknown').replace(/[^\w-]/g, '_');
  return join(dir, `campus-edited-${safe}.flag`);
}
