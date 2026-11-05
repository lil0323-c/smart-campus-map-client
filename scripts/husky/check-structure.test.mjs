#!/usr/bin/env node
// check-structure.mjs 的纯函数单测：lint-staged glob 解析、lint --ext 解析、集合差异。
// 主流程（真实仓库扫描）由 pnpm check:structure 与 pre-commit 真实执行背书，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { diffExts, parseLintExts, parseStagedGlob } from './check-structure.mjs';

test('parseStagedGlob：花括号多扩展与单扩展两种形态', () => {
  assert.deepEqual([...parseStagedGlob('*.{ts,tsx,mts,cts,mjs,js,cjs}')].sort(), [
    '.cjs', '.cts', '.js', '.mjs', '.mts', '.ts', '.tsx',
  ]);
  assert.deepEqual([...parseStagedGlob('*.ts')], ['.ts']);
});

test('parseStagedGlob：无法解析的形态返回 null（不静默吞掉）', () => {
  for (const bad of ['*.{}', 'src/**/*.ts', '*.{ts,tsx', 'ts', '**/*.ts']) {
    assert.equal(parseStagedGlob(bad), null, bad);
  }
});

test('parseLintExts：从 lint 命令提取 --ext 列表；缺 --ext 为空', () => {
  assert.deepEqual(parseLintExts('eslint . --ext .ts,.tsx,.mjs'), ['.ts', '.tsx', '.mjs']);
  assert.deepEqual(parseLintExts('eslint  --ext   .ts,.js'), ['.ts', '.js'], '多余空白');
  assert.deepEqual(parseLintExts('eslint .'), []);
  assert.deepEqual(parseLintExts(undefined), []);
});

test('diffExts：缺、多、相等三种情形', () => {
  const base = new Set(['.ts', '.tsx', '.mjs']);
  assert.deepEqual(diffExts(base, new Set(['.ts'])), { missing: ['.tsx', '.mjs'], extra: [] });
  assert.deepEqual(diffExts(base, new Set(['.ts', '.tsx', '.mjs', '.vue'])), {
    missing: [],
    extra: ['.vue'],
  });
  assert.deepEqual(diffExts(base, new Set(['.mjs', '.tsx', '.ts'])), { missing: [], extra: [] }, '顺序无关');
});
