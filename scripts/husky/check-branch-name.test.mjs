#!/usr/bin/env node
// check-branch-name.mjs 的行为单测：BRANCH_RE 正/反例（纯函数层）+
// 协议层（临时 git 仓库真实执行）：合法分支静默通过、非法分支 exit 1、
// detached HEAD 静默放行（H2：不得栈追踪阻断）。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';

import { BRANCH_RE } from './check-branch-name.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'check-branch-name.mjs');

// ---------- BRANCH_RE（纯函数层） ----------

test('BRANCH_RE：主干与六个全词前缀通过', () => {
  for (const ok of ['master', 'main', 'feature/map-search', 'bugfix/x', 'hotfix/x', 'chore/x', 'docs/x', 'refactor/x']) {
    assert.ok(BRANCH_RE.test(ok), ok);
  }
});

test('BRANCH_RE：裸词、错误前缀、空前缀描述不通过', () => {
  for (const bad of ['foo', 'feat/x', 'FEATURE/x', 'feature/', 'fix-bug', 'develop']) {
    assert.ok(!BRANCH_RE.test(bad), bad);
  }
});

// ---------- 协议层（临时 git 仓库） ----------

const repos = [];
after(() => repos.forEach((r) => rmSync(r, { recursive: true, force: true })));

function makeRepo() {
  const dir = mkdtempSync(join(tmpdir(), 'branch-name-test-'));
  repos.push(dir);
  const git = (args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
  git(['init', '-q', '-b', 'main']);
  git(['-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '--allow-empty', '-m', 'init']);
  return git;
}

const runHook = (cwd) => spawnSync(process.execPath, [HOOK], { cwd, encoding: 'utf8' });

test('协议：合法分支 exit 0 且无输出', () => {
  const git = makeRepo();
  const r = runHook(git(['rev-parse', '--show-toplevel']).trim());
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
});

test('协议：非法分支 exit 1 且报错提示规范', () => {
  const git = makeRepo();
  const cwd = git(['rev-parse', '--show-toplevel']).trim();
  git(['switch', '-c', 'foo']);
  const r = runHook(cwd);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /分支名 'foo' 不符合规范/);
});

test('协议：detached HEAD 静默放行（exit 0、无栈追踪、无 fatal 输出）', () => {
  const git = makeRepo();
  const cwd = git(['rev-parse', '--show-toplevel']).trim();
  git(['checkout', '-q', '--detach', 'HEAD']);
  const r = runHook(cwd);
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
});
