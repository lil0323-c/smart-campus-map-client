#!/usr/bin/env node
// mark-edit 的行为单测：judge 的 shouldMark / decideMark（门禁触发集合映射、项目内外判定）、
// flag 路径约定（路径经 session-flag.mjs 与 check-after-edit 共享，两侧天然一致）
// + claude adapter 协议层。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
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
    assert.equal(shouldMark(f), true, f);
  }
});

test('shouldMark：无门禁对应的类型不触发（含大小写归一）', () => {
  assert.equal(shouldMark('AGENTS.md'), false);
  assert.equal(shouldMark('preview.html'), false);
  assert.equal(shouldMark('Makefile'), false);
  assert.equal(shouldMark('A.CSS'), true, '扩展名大小写不敏感');
  assert.equal(shouldMark('A.JSON'), true, '扩展名大小写不敏感');
});

test('decideMark：项目内触发类型 → mark，其余 → skip', () => {
  assert.equal(decideMark({ input: { file_path: 'sites/web/src/a.css' }, cwd: CWD }).action, 'mark');
  assert.equal(decideMark({ input: { file_path: `${CWD}/sites/web/src/a.ts` }, cwd: CWD }).action, 'mark');
  assert.equal(decideMark({ input: { file_path: 'AGENTS.md' }, cwd: CWD }).action, 'skip');
  assert.equal(decideMark({ input: { file_path: '/tmp/job-workspace/draft.json' }, cwd: CWD }).action, 'skip');
  assert.equal(decideMark({ input: {}, cwd: CWD }).action, 'skip');
  assert.equal(decideMark({ input: undefined, cwd: CWD }).action, 'skip');
  // input.path 别名同样识别
  assert.equal(decideMark({ input: { path: 'sites/web/src/a.css' }, cwd: CWD }).action, 'mark');
});

test('flagPath：按 session_id 隔离，文件名非法字符清洗', () => {
  assert.notEqual(flagPath('sess-a'), flagPath('sess-b'));
  assert.ok(flagPath('sess-a').endsWith('campus-edited-sess-a.flag'));
  assert.ok(flagPath('a/b c').endsWith('campus-edited-a_b_c.flag'));
  assert.ok(flagPath(undefined).endsWith('campus-edited-unknown.flag'));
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
    assert.equal(r1.status, 0);
    assert.ok(existsSync(flag), 'css 编辑应写入 flag');

    rmSync(flag, { force: true });
    const r2 = runHook({ tool_input: { file_path: '/repo/AGENTS.md' } }, sid);
    assert.equal(r2.status, 0);
    assert.ok(!existsSync(flag), 'md 编辑不应写入 flag');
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
    assert.equal(r.status, 0);
    assert.ok(!existsSync(flag), '项目外文件不应写入 flag');
  } finally {
    rmSync(flag, { force: true });
  }
});
