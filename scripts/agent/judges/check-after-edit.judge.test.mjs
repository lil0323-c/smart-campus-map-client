#!/usr/bin/env node
// check-after-edit 的行为单测：judge 的 decide 两级门禁语义（enforce/warn/skip）+
// CHECKS 检查项清单 + claude adapter 协议层（无 flag 秒退 / fail-open / flag 保留）。
// 有 flag 时会真实执行 pnpm lint / typecheck / check:design（重量级），其正确性由门禁自身
// 输出与 pre-commit 覆盖，不在单测里重复跑。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { decide, CHECKS } from './check-after-edit.judge.mjs';
import { flagPath } from '../session-flag.mjs';

const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), '../claude/check-after-edit.mjs');

test('decide：无 flag 一律 skip（stop_hook_active 不影响）', () => {
  assert.equal(decide({ flagExists: false, stopHookActive: false }), 'skip');
  assert.equal(decide({ flagExists: false, stopHookActive: true }), 'skip');
});

test('decide：有 flag 时首次 enforce、stop_hook_active 降级 warn（防死循环）', () => {
  assert.equal(decide({ flagExists: true, stopHookActive: false }), 'enforce');
  assert.equal(decide({ flagExists: true, stopHookActive: true }), 'warn');
});

test('CHECKS：门禁检查项为 lint / typecheck / check:design', () => {
  assert.deepEqual(
    CHECKS.map(([cmd, args]) => [cmd, ...args].join(' ')),
    ['pnpm lint', 'pnpm typecheck', 'pnpm check:design'],
  );
});

// —— 协议层（子进程，claude adapter）——

test('协议：无本会话 flag 时 exit 0 且无输出（秒退）', () => {
  const r = spawnSync('node', [ADAPTER], {
    input: JSON.stringify({ session_id: `test-no-flag-${process.pid}` }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
});

test('协议：畸形 JSON fail-open（exit 0 不阻塞）', () => {
  const r = spawnSync('node', [ADAPTER], { input: 'not a json', encoding: 'utf8' });
  assert.equal(r.status, 0);
});

test('协议：有 flag 但 pnpm 无法启动 → fail-open（exit 0 + 保留 flag 下轮重试）', () => {
  const session = `test-spawn-fail-${process.pid}`;
  const flag = flagPath(session);
  writeFileSync(flag, 'x');
  try {
    // PATH 置空使 pnpm 必然 ENOENT；node 自身用绝对路径启动
    const r = spawnSync(process.execPath, [ADAPTER], {
      input: JSON.stringify({ session_id: session }),
      encoding: 'utf8',
      env: { ...process.env, PATH: '/nonexistent' },
    });
    assert.equal(r.status, 0);
    assert.match(r.stderr, /无法执行 pnpm/);
    assert.ok(existsSync(flag), 'flag 应保留');
  } finally {
    rmSync(flag, { force: true });
  }
});
