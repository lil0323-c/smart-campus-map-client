#!/usr/bin/env node
// design-watch.mjs 的协议层单测（子进程，claude adapter）：
// --drift 模式全量检查后退出 0；无参数（误调用）静默退出 0。
// 校验逻辑本身（产物重建 diff / SPEC 一致性）由 check:design 覆盖，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), 'design-watch.mjs');

test('协议：--drift 在干净仓库下 exit 0 且无报告', () => {
  const r = spawnSync('node', [ADAPTER, '--drift'], { encoding: 'utf8' });
  expect(r.status).toBe(0);
  expect(r.stderr).toBe('');
});

test('协议：无参数（非 --drift 调用）静默 exit 0', () => {
  const r = spawnSync('node', [ADAPTER], { input: '{}', encoding: 'utf8' });
  expect(r.status).toBe(0);
  expect(r.stdout).toBe('');
  expect(r.stderr).toBe('');
});
