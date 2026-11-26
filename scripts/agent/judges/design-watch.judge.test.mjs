#!/usr/bin/env node
// design-watch 的行为单测：judge 的 classify / writtenContent / planPostEdit（文件分类、
// 触发计划、色值违规识别）+ claude adapter 协议层（src 硬编码色值提醒 / 豁免）。
// runChecks（产物重建 diff / SPEC 一致性）是重量级仓库检查，由 check:design 覆盖，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { classify, writtenContent, planPostEdit } from './design-watch.judge.mjs';
import { extOf, normalizeRel } from '../path-util.mjs';

const CWD = '/repo';
const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), '../claude/design-watch.mjs');
const NONE = { tokens: false, build: false, dist: false, wrapper: false, spec: false, src: false };

test('classify：design 源/产物/SPEC 各归其位', () => {
  expect(classify('packages/design/tokens/tokens.json')).toEqual({ ...NONE, tokens: true });
  expect(classify('packages/design/tokens/build.mjs')).toEqual({ ...NONE, build: true });
  expect(classify('packages/web-shared/tokens/dist/index.css')).toEqual({ ...NONE, dist: true });
  expect(classify('packages/web-shared/tokens/scripts/build.mjs')).toEqual({ ...NONE, wrapper: true });
  expect(classify('packages/design/docs/DESIGN-SPEC.md')).toEqual({ ...NONE, spec: true });
  expect(classify('packages/design/docs/DESIGN-SPEC-APP.md')).toEqual({ ...NONE, spec: true });
});

test('classify：src 识别（SCAN_DIRS 内 .ts/.tsx/.css/.less/.scss/.sass，扩展名大小写不敏感）', () => {
  expect(classify('sites/web/src/App.tsx')).toEqual({ ...NONE, src: true });
  expect(classify('sites/admin/src/a.ts')).toEqual({ ...NONE, src: true });
  expect(classify('packages/web-shared/ui/src/a.css')).toEqual({ ...NONE, src: true });
  expect(classify('sites/web/src/a.less')).toEqual({ ...NONE, src: true });
  expect(classify('sites/web/src/a.scss')).toEqual({ ...NONE, src: true });
  expect(classify('sites/web/src/A.CSS'), '扩展名大小写').toEqual({ ...NONE, src: true });
  expect(classify('sites/web/src/a.md')).toEqual(NONE);
  expect(classify('scripts/x.ts'), '不在 SCAN_DIRS 内').toEqual(NONE);
  expect(classify('README.md')).toEqual(NONE);
});

test('normalizeRel：cwd 前缀须带 / 边界，容忍尾斜杠', () => {
  expect(normalizeRel('/repo/packages/design/tokens/tokens.json', '/repo')).toBe('packages/design/tokens/tokens.json');
  expect(normalizeRel('/repo/packages/x.css', '/repo/'), 'cwd 尾斜杠').toBe('packages/x.css');
  expect(normalizeRel('/repo-other/x.css', '/repo'), '兄弟前缀路径不误切').toBe('/repo-other/x.css');
  expect(normalizeRel('packages/x.css', '/repo'), '相对路径原样').toBe('packages/x.css');
});

test('extOf：取扩展名并小写化，无扩展名为空串', () => {
  expect(extOf('A.TSX')).toBe('.tsx');
  expect(extOf('a.css')).toBe('.css');
  expect(extOf('Makefile')).toBe('');
});

test('writtenContent：Write 的 content / Edit 的 new_string / MultiEdit 的 edits', () => {
  expect(writtenContent({ content: 'a' })).toBe('a');
  expect(writtenContent({ new_string: 'b' })).toBe('b');
  expect(writtenContent({ edits: [{ new_string: 'x' }, { new_string: 'y' }] })).toBe('x\ny');
  expect(writtenContent({})).toBe('');
});

test('writtenContent 兜底：edits 条目缺 new_string / 为 null 时按空串拼', () => {
  expect(writtenContent({ edits: [{}] })).toBe('');
  expect(writtenContent({ edits: [null, { new_string: 'x' }] })).toBe('\nx');
});

test('planPostEdit：无关文件 skip', () => {
  expect(planPostEdit({ input: { file_path: 'README.md', new_string: 'x' }, cwd: CWD }).action).toBe('skip');
  expect(planPostEdit({ input: {}, cwd: CWD }).action).toBe('skip');
  expect(planPostEdit({ input: undefined, cwd: CWD }).action).toBe('skip');
});

test('planPostEdit 兜底：src 编辑无写入内容时不扫色值直接 skip', () => {
  expect(planPostEdit({ input: { file_path: 'sites/web/src/a.css' }, cwd: CWD }).action).toBe('skip');
});

test('planPostEdit：design 源/产物文件 → run-checks 且 scope 正确', () => {
  const tokens = planPostEdit({ input: { file_path: 'packages/design/tokens/tokens.json' }, cwd: CWD });
  expect(tokens).toEqual({ action: 'run-checks', rel: 'packages/design/tokens/tokens.json', scope: { dist: true, spec: true } });

  const spec = planPostEdit({ input: { file_path: 'packages/design/docs/DESIGN-SPEC.md' }, cwd: CWD });
  expect(spec.scope).toEqual({ dist: false, spec: true });

  const dist = planPostEdit({ input: { file_path: 'packages/web-shared/tokens/dist/index.css' }, cwd: CWD });
  expect(dist.scope).toEqual({ dist: true, spec: false });

  const build = planPostEdit({ input: { file_path: 'packages/design/tokens/build.mjs' }, cwd: CWD });
  expect(build.scope).toEqual({ dist: true, spec: false });

  // 绝对路径归一后同样触发
  const abs = planPostEdit({ input: { file_path: `${CWD}/packages/design/tokens/tokens.json` }, cwd: CWD });
  expect(abs.action).toBe('run-checks');
});

test('planPostEdit：src 写入颜色字面值 → report-colors；design-allow 豁免 / 无色值 → skip', () => {
  const hit = planPostEdit({
    input: { file_path: 'sites/web/src/a.css', content: '.a { color: #ffffff; }' },
    cwd: CWD,
  });
  expect(hit.action).toBe('report-colors');
  expect(hit.rel).toBe('sites/web/src/a.css');
  expect(hit.violations.length > 0).toBeTruthy();

  const exempt = planPostEdit({
    input: { file_path: 'sites/web/src/a.css', content: '.a { color: #ffffff; } // design-allow' },
    cwd: CWD,
  });
  expect(exempt.action).toBe('skip');

  const clean = planPostEdit({
    input: { file_path: 'sites/web/src/a.css', content: '.a { color: var(--campus-primary); }' },
    cwd: CWD,
  });
  expect(clean.action).toBe('skip');
});

// —— 协议层（子进程，claude adapter）——

function runHook(payload) {
  return spawnSync('node', [ADAPTER], { input: JSON.stringify(payload), encoding: 'utf8' });
}
const writeSrc = (content) => ({
  tool_name: 'Write',
  tool_input: { file_path: '/repo/sites/web/src/a.css', content },
  cwd: '/repo',
});

test('协议：无关文件秒退 exit 0 无输出', () => {
  const r = runHook({ tool_name: 'Edit', tool_input: { file_path: '/repo/README.md', new_string: 'x' }, cwd: '/repo' });
  expect(r.status).toBe(0);
  expect(r.stdout).toBe('');
  expect(r.stderr).toBe('');
});

test('协议：src 写入颜色字面值 → exit 2 且 stderr 报告', () => {
  const r = runHook(writeSrc('.a { color: #ffffff; }'));
  expect(r.status).toBe(2);
  expect(r.stderr).toMatch(/颜色字面值/);
  expect(r.stderr).toMatch(/规范修改流程/);
});

test('协议：// design-allow 行豁免 → exit 0', () => {
  const r = runHook(writeSrc('.a { color: #ffffff; } // design-allow'));
  expect(r.status).toBe(0);
});

test('协议：畸形 JSON fail-open（exit 0 不阻塞）', () => {
  const r = spawnSync('node', [ADAPTER], { input: 'not a json', encoding: 'utf8' });
  expect(r.status).toBe(0);
});
