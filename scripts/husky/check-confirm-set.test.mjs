#!/usr/bin/env node
// check-confirm-set.mjs 的纯函数单测：ask 兜底条目生成、双向比对、文档清单比对。
// 主流程（读真实 settings.json / AGENTS.md / 调 pre-tool-guard --describe）
// 由 pnpm check:confirm-set 与 pre-commit 真实执行背书，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { diffAskRules, expectedAskRules, missingDocForms } from './check-confirm-set.mjs';

const GLOBS = ['scripts/**/*.mjs', '.husky/**'];

test('expectedAskRules：每个 glob 生成 Edit/Write 两条', () => {
  assert.deepEqual(expectedAskRules(GLOBS), [
    'Edit(./scripts/**/*.mjs)',
    'Write(./scripts/**/*.mjs)',
    'Edit(./.husky/**)',
    'Write(./.husky/**)',
  ]);
});

test('diffAskRules：一致时无问题', () => {
  const expected = expectedAskRules(GLOBS);
  assert.deepEqual(diffAskRules(expected, [...expected].reverse()), []);
});

test('diffAskRules：ask 缺兜底与多余条目双向检出', () => {
  const expected = expectedAskRules(GLOBS);
  const problems = diffAskRules(expected, [
    ...expected.slice(1), // 缺第一条
    'Edit(./README.md)', // 多余
  ]);
  assert.ok(problems.some((p) => p.includes('缺少兜底条目：Edit(./scripts/**/*.mjs)')));
  assert.ok(problems.some((p) => p.includes('确认集之外的文件条目：Edit(./README.md)')));
  assert.equal(problems.length, 2);
});

test('missingDocForms：反引号形态才计数，缺失时报出', () => {
  const text = '需确认：`scripts/**/*.mjs`（不含 .test.mjs）、`.husky/`、AGENTS.md';
  assert.deepEqual(missingDocForms(['scripts/**/*.mjs', '.husky/'], text), []);
  assert.deepEqual(
    missingDocForms(['scripts/**/*.mjs', '.claude/settings*.json'], text),
    ['AGENTS.md「需确认的文件」清单未提及：.claude/settings*.json'],
  );
});
