#!/usr/bin/env node
// design-watch.mjs 的行为单测：classify 的文件分类、normalizeRel 的 cwd 归一化、
// writtenContent 的取文本逻辑 + 协议层（src 硬编码色值提醒 / 豁免）。
// runChecks（产物重建 diff / SPEC 一致性）是重量级仓库检查，由 check:design 覆盖，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { classify, writtenContent } from './design-watch.mjs';
import { extOf, normalizeRel } from './path-util.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), 'design-watch.mjs');
const NONE = { tokens: false, build: false, dist: false, wrapper: false, spec: false, src: false };

test('classify：design 源/产物/SPEC 各归其位', () => {
  assert.deepEqual(classify('packages/design/tokens/tokens.json'), { ...NONE, tokens: true });
  assert.deepEqual(classify('packages/design/tokens/build.mjs'), { ...NONE, build: true });
  assert.deepEqual(classify('packages/web-shared/tokens/dist/index.css'), { ...NONE, dist: true });
  assert.deepEqual(classify('packages/web-shared/tokens/scripts/build.mjs'), { ...NONE, wrapper: true });
  assert.deepEqual(classify('packages/design/docs/DESIGN-SPEC.md'), { ...NONE, spec: true });
  assert.deepEqual(classify('packages/design/docs/DESIGN-SPEC-APP.md'), { ...NONE, spec: true });
});

test('classify：src 识别（SCAN_DIRS 内 .ts/.tsx/.css/.less/.scss/.sass，扩展名大小写不敏感）', () => {
  assert.deepEqual(classify('sites/web/src/App.tsx'), { ...NONE, src: true });
  assert.deepEqual(classify('sites/admin/src/a.ts'), { ...NONE, src: true });
  assert.deepEqual(classify('packages/web-shared/components/src/a.css'), { ...NONE, src: true });
  assert.deepEqual(classify('sites/web/src/a.less'), { ...NONE, src: true });
  assert.deepEqual(classify('sites/web/src/a.scss'), { ...NONE, src: true });
  assert.deepEqual(classify('sites/web/src/A.CSS'), { ...NONE, src: true }, '扩展名大小写');
  assert.deepEqual(classify('sites/web/src/a.md'), NONE);
  assert.deepEqual(classify('scripts/x.ts'), NONE, '不在 SCAN_DIRS 内');
  assert.deepEqual(classify('README.md'), NONE);
});

test('normalizeRel：cwd 前缀须带 / 边界，容忍尾斜杠', () => {
  assert.equal(normalizeRel('/repo/packages/design/tokens/tokens.json', '/repo'), 'packages/design/tokens/tokens.json');
  assert.equal(normalizeRel('/repo/packages/x.css', '/repo/'), 'packages/x.css', 'cwd 尾斜杠');
  assert.equal(normalizeRel('/repo-other/x.css', '/repo'), '/repo-other/x.css', '兄弟前缀路径不误切');
  assert.equal(normalizeRel('packages/x.css', '/repo'), 'packages/x.css', '相对路径原样');
});

test('extOf：取扩展名并小写化，无扩展名为空串', () => {
  assert.equal(extOf('A.TSX'), '.tsx');
  assert.equal(extOf('a.css'), '.css');
  assert.equal(extOf('Makefile'), '');
});

test('writtenContent：Write 的 content / Edit 的 new_string / MultiEdit 的 edits', () => {
  assert.equal(writtenContent({ content: 'a' }), 'a');
  assert.equal(writtenContent({ new_string: 'b' }), 'b');
  assert.equal(writtenContent({ edits: [{ new_string: 'x' }, { new_string: 'y' }] }), 'x\ny');
  assert.equal(writtenContent({}), '');
});

// —— 协议层（子进程）——

function runHook(payload) {
  return spawnSync('node', [HOOK], { input: JSON.stringify(payload), encoding: 'utf8' });
}
const writeSrc = (content) => ({
  tool_name: 'Write',
  tool_input: { file_path: '/repo/sites/web/src/a.css', content },
  cwd: '/repo',
});

test('协议：无关文件秒退 exit 0 无输出', () => {
  const r = runHook({ tool_name: 'Edit', tool_input: { file_path: '/repo/README.md', new_string: 'x' }, cwd: '/repo' });
  assert.equal(r.status, 0);
  assert.equal(r.stdout, '');
  assert.equal(r.stderr, '');
});

test('协议：src 写入颜色字面值 → exit 2 且 stderr 报告', () => {
  const r = runHook(writeSrc('.a { color: #ffffff; }'));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /颜色字面值/);
  assert.match(r.stderr, /规范修改流程/);
});

test('协议：// design-allow 行豁免 → exit 0', () => {
  const r = runHook(writeSrc('.a { color: #ffffff; } // design-allow'));
  assert.equal(r.status, 0);
});

test('协议：畸形 JSON fail-open（exit 0 不阻塞）', () => {
  const r = spawnSync('node', [HOOK], { input: 'not a json', encoding: 'utf8' });
  assert.equal(r.status, 0);
});
