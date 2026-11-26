#!/usr/bin/env node
// mark-edit 的行为单测：judge 的 shouldMark / decideMark（门禁触发集合映射、项目内外判定）、
// flag 路径约定（路径经 session-flag.mjs 与 check-after-edit 共享，两侧天然一致）
// + claude adapter 协议层。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { expect, test } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { shouldMark, decideMark } from './mark-edit.judge.mjs';
import { flagPath } from '../session-flag.mjs';

const CWD = '/repo';
const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), '../claude/mark-edit.mjs');

test('shouldMark：代码 / json / 样式文件触发门禁标记', () => {
  for (const f of [
    'a.ts', 'a.tsx', 'a.mts', 'a.cts', 'a.mjs', 'a.js', 'a.cjs',
    'tokens.json',
    'a.css', 'a.less', 'a.scss', 'a.sass',
  ]) {
    expect(shouldMark(f), f).toBe(true);
  }
});

test('shouldMark：无门禁对应的类型不触发（含大小写归一）', () => {
  expect(shouldMark('AGENTS.md')).toBe(false);
  expect(shouldMark('preview.html')).toBe(false);
  expect(shouldMark('Makefile')).toBe(false);
  expect(shouldMark('A.CSS'), '扩展名大小写不敏感').toBe(true);
  expect(shouldMark('A.JSON'), '扩展名大小写不敏感').toBe(true);
});

test('decideMark：项目内触发类型 → mark，其余 → skip', () => {
  expect(decideMark({ input: { file_path: 'sites/web/src/a.css' }, cwd: CWD }).action).toBe('mark');
  expect(decideMark({ input: { file_path: `${CWD}/sites/web/src/a.ts` }, cwd: CWD }).action).toBe('mark');
  expect(decideMark({ input: { file_path: 'AGENTS.md' }, cwd: CWD }).action).toBe('skip');
  expect(decideMark({ input: { file_path: '/tmp/job-workspace/draft.json' }, cwd: CWD }).action).toBe('skip');
  expect(decideMark({ input: {}, cwd: CWD }).action).toBe('skip');
  expect(decideMark({ input: undefined, cwd: CWD }).action).toBe('skip');
  // input.path 别名同样识别
  expect(decideMark({ input: { path: 'sites/web/src/a.css' }, cwd: CWD }).action).toBe('mark');
});

test('flagPath：按 session_id 隔离，文件名非法字符清洗', () => {
  expect(flagPath('sess-a')).not.toBe(flagPath('sess-b'));
  expect(flagPath('sess-a').endsWith('campus-edited-sess-a.flag')).toBeTruthy();
  expect(flagPath('a/b c').endsWith('campus-edited-a_b_c.flag')).toBeTruthy();
  expect(flagPath(undefined).endsWith('campus-edited-unknown.flag')).toBeTruthy();
});

// —— 协议层（子进程，claude adapter）——

function runHook(payload, sessionId) {
  return spawnSync('node', [ADAPTER], {
    input: JSON.stringify({ session_id: sessionId, cwd: '/repo', ...payload }),
    encoding: 'utf8',
  });
}

test('协议：css 编辑写入本会话 flag，md 不写', () => {
  const sid = `test-mark-${process.pid}`;
  const flag = flagPath(sid);
  rmSync(flag, { force: true });
  try {
    const r1 = runHook({ tool_input: { file_path: '/repo/sites/web/src/a.css' } }, sid);
    expect(r1.status).toBe(0);
    expect(existsSync(flag)).toBeTruthy();

    rmSync(flag, { force: true });
    const r2 = runHook({ tool_input: { file_path: '/repo/AGENTS.md' } }, sid);
    expect(r2.status).toBe(0);
    expect(!existsSync(flag)).toBeTruthy();
  } finally {
    rmSync(flag, { force: true });
  }
});

test('协议：项目外的绝对路径不标记', () => {
  const sid = `test-outside-${process.pid}`;
  const flag = flagPath(sid);
  rmSync(flag, { force: true });
  try {
    const r = runHook({ tool_input: { file_path: '/tmp/job-workspace/draft.json' } }, sid);
    expect(r.status).toBe(0);
    expect(!existsSync(flag)).toBeTruthy();
  } finally {
    rmSync(flag, { force: true });
  }
});
