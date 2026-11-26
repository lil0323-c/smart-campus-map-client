#!/usr/bin/env node
// check-commit-msg.mjs 的行为单测：COMMIT_MSG_RE / AUTO_MSG_RE 正反例（纯函数层）+
// 协议层（临时提交信息文件真实执行）：合法通过、无空格拒绝（H1 锁定）、自动生成放行。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';

import { AUTO_MSG_RE, COMMIT_MSG_RE } from './check-commit-msg.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'check-commit-msg.mjs');

// ---------- 纯函数层 ----------

test('COMMIT_MSG_RE：八个 type + 可选 scope 通过', () => {
  for (const ok of [
    'feat: 地图页增加关键词搜索',
    'fix: 修复定位漂移',
    'chore: 升级依赖',
    'docs: 更新 README',
    'refactor: 拆分组件',
    'test: 补用例',
    'build: 调整产物路径',
    'ci: 加缓存',
    'feat(map): 支持搜索',
  ]) {
    assert.ok(COMMIT_MSG_RE.test(ok), ok);
  }
});

test('COMMIT_MSG_RE：无空格 / 多空格 / 非法 type / 缺冒号描述不通过（H1：与文档口径一致）', () => {
  for (const bad of [
    'feat:地图页增加关键词搜索',
    'feat:  地图（两个空格）',
    'feat : 空格在冒号前',
    'feat map: 缺少冒号',
    'feature: 非法 type',
    'feat:',
  ]) {
    assert.ok(!COMMIT_MSG_RE.test(bad), bad);
  }
});

test('AUTO_MSG_RE：git 自动生成的提交信息放行', () => {
  for (const auto of ['Merge branch x', 'Revert "feat: y"', 'fixup! feat: y', 'squash! z']) {
    assert.ok(AUTO_MSG_RE.test(auto), auto);
  }
});

// ---------- 协议层（临时提交信息文件） ----------

const dir = mkdtempSync(join(tmpdir(), 'commit-msg-test-'));
after(() => rmSync(dir, { recursive: true, force: true }));

function runHook(message) {
  const file = join(dir, 'COMMIT_EDITMSG');
  writeFileSync(file, message);
  return spawnSync(process.execPath, [HOOK, file], { encoding: 'utf8' });
}

test('协议：合法提交信息 exit 0 且无输出', () => {
  const r = runHook('feat: 地图页增加关键词搜索\n');
  assert.equal(r.status, 0);
  assert.equal(r.stderr, '');
});

test('协议：冒号后无空格 → exit 1 且提示正确格式（H1）', () => {
  const r = runHook('feat:地图页增加关键词搜索\n');
  assert.equal(r.status, 1);
  assert.match(r.stderr, /不符合 Conventional Commits/);
  assert.match(r.stderr, /冒号后一个空格/);
});

test('协议：Merge 提交信息 exit 0（自动生成放行）', () => {
  const r = runHook("Merge branch 'feature/x' into main\n");
  assert.equal(r.status, 0);
});
