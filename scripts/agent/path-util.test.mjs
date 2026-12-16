#!/usr/bin/env node
// path-util.mjs 的行为单测：路径归一化（cwd 边界）与扩展名判定。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { expect, test } from 'vitest';

import { extOf, normalizeRel } from './path-util.mjs';

test('normalizeRel：cwd 前缀须带 / 边界，容忍尾斜杠', () => {
  expect(normalizeRel('/repo/packages/design/tokens/tokens.json', '/repo')).toBe(
    'packages/design/tokens/tokens.json',
  );
  expect(normalizeRel('/repo/packages/x.css', '/repo/'), 'cwd 尾斜杠').toBe('packages/x.css');
  expect(normalizeRel('/repo-other/x.css', '/repo'), '兄弟前缀路径不误切').toBe('/repo-other/x.css');
  expect(normalizeRel('packages/x.css', '/repo'), '相对路径原样').toBe('packages/x.css');
});

test('extOf：取扩展名并小写化，无扩展名为空串', () => {
  expect(extOf('A.TSX')).toBe('.tsx');
  expect(extOf('a.css')).toBe('.css');
  expect(extOf('Makefile')).toBe('');
});
