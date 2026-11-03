#!/usr/bin/env node
// PostToolUse：编辑后自动排版（与 lint-staged 同策略：--fix-type layout 只修排版不动逻辑），
// 并标记本回合有代码改动（供 Stop 门禁判断是否跑验证）
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const LINTABLE = /\.(ts|tsx|mts|cts|mjs|js|cjs|json)$/;

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(raw);
    const input = payload.tool_input ?? {};
    const file = input.file_path ?? input.path ?? '';
    if (!LINTABLE.test(file)) process.exit(0); // md 等文件不触发
    if (/\.(ts|tsx|mts|cts|mjs|js|cjs)$/.test(file)) {
      try {
        execFileSync('pnpm', ['exec', 'eslint', '--fix', '--fix-type', 'layout', file], { stdio: 'ignore' });
      } catch { /* 排版失败不阻塞，Stop 门禁兜底 */ }
    }
    writeFileSync(join(tmpdir(), 'campus-edited.flag'), String(Date.now()));
  } catch { /* fail-open */ }
  process.exit(0);
});
