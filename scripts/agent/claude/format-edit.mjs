#!/usr/bin/env node
// PostToolUse 钩子（Claude Code adapter）：编辑后自动排版（与 lint-staged 同策略：
// --fix-type layout 只修排版不动逻辑）。职责单一：只排版。
// 判定逻辑在 ../judges/format-edit.judge.mjs（纯函数）；本层只做 stdin 接线与 eslint 执行。
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { decideFormat } from '../judges/format-edit.judge.mjs';

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const payload = JSON.parse(raw);
      const decision = decideFormat({
        input: payload.tool_input ?? {},
        cwd: payload.cwd ?? process.cwd(),
      });
      if (decision.action !== 'format') return;
      try {
        execFileSync('pnpm', ['exec', 'eslint', '--fix', '--fix-type', 'layout', decision.file], { stdio: 'ignore' });
      } catch { /* 排版失败不阻塞，lint 门禁兜底 */ }
    } catch { /* fail-open */ }
  });
}
