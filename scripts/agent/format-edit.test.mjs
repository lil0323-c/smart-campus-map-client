#!/usr/bin/env node
// format-edit.mjs 的行为单测：shouldLint 的排版集合映射 + 协议层（fail-open / 秒退）。
// 触发 eslint 的用例会真实调用 pnpm exec（重量级），由日常使用与 lint 门禁覆盖，不在此重复。
// 「本回合有改动」标记是 mark-edit.mjs 的职责，测试见同名 .test.mjs。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { shouldLint } from './format-edit.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'format-edit.mjs');

test('shouldLint：排版集合与根 lint / lint-staged 一致', () => {
  for (const f of ['a.ts', 'a.tsx', 'a.mts', 'a.cts', 'a.mjs', 'a.js', 'a.cjs']) {
    assert.equal(shouldLint(f), true, f);
  }
});

test('shouldLint：非排版类型不触发（含大小写归一）', () => {
  for (const f of ['tokens.json', 'a.css', 'a.less', 'AGENTS.md', 'preview.html', 'Makefile']) {
    assert.equal(shouldLint(f), false, f);
  }
  assert.equal(shouldLint('A.TS'), true, '扩展名大小写不敏感');
});

// —— 协议层（子进程）——

test('协议：非排版文件秒退 exit 0 无输出', () => {
  const r = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_input: { file_path: '/repo/AGENTS.md' }, cwd: '/repo' }),
    encoding: 'utf8',
  });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
});

test('协议：畸形 JSON fail-open（exit 0 不阻塞）', () => {
  const r = spawnSync('node', [HOOK], { input: 'not a json', encoding: 'utf8' });
  assert.equal(r.status, 0);
});
