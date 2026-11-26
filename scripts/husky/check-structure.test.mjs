#!/usr/bin/env node
// check-structure.mjs 的纯函数单测：lint-staged glob 解析、lint --ext 解析、集合差异。
// 主流程（真实仓库扫描）由 pnpm check:structure 与 pre-commit 真实执行背书，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { expect, test } from 'vitest';

import { diffExts, parseLintExts, parseStagedGlob } from './check-structure.mjs';

test('parseStagedGlob：花括号多扩展与单扩展两种形态', () => {
  expect([...parseStagedGlob('*.{ts,tsx,mts,cts,mjs,js,cjs}')].sort()).toEqual([
    '.cjs', '.cts', '.js', '.mjs', '.mts', '.ts', '.tsx',
  ]);
  expect([...parseStagedGlob('*.ts')]).toEqual(['.ts']);
});

test('parseStagedGlob：无法解析的形态返回 null（不静默吞掉）', () => {
  for (const bad of ['*.{}', 'src/**/*.ts', '*.{ts,tsx', 'ts', '**/*.ts']) {
    expect(parseStagedGlob(bad), bad).toBe(null);
  }
});

test('parseLintExts：从 lint 命令提取 --ext 列表；缺 --ext 为空', () => {
  expect(parseLintExts('eslint . --ext .ts,.tsx,.mjs')).toEqual(['.ts', '.tsx', '.mjs']);
  expect(parseLintExts('eslint  --ext   .ts,.js'), '多余空白').toEqual(['.ts', '.js']);
  expect(parseLintExts('eslint .')).toEqual([]);
  expect(parseLintExts(undefined)).toEqual([]);
});

test('diffExts：缺、多、相等三种情形', () => {
  const base = new Set(['.ts', '.tsx', '.mjs']);
  expect(diffExts(base, new Set(['.ts']))).toEqual({ missing: ['.tsx', '.mjs'], extra: [] });
  expect(diffExts(base, new Set(['.ts', '.tsx', '.mjs', '.vue']))).toEqual({
    missing: [],
    extra: ['.vue'],
  });
  expect(diffExts(base, new Set(['.mjs', '.tsx', '.ts'])), '顺序无关').toEqual({ missing: [], extra: [] });
});
