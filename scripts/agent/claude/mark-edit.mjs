#!/usr/bin/env node
// PostToolUse 钩子（Claude Code adapter）：编辑后按会话标记「本回合有代码改动」
// （供 Stop 门禁 check-after-edit 判断是否跑验证）。职责单一：只打标记。
// 判定逻辑在 ../judges/mark-edit.judge.mjs（纯函数）；本层只做 stdin 接线与写 flag。
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { flagPath } from '../session-flag.mjs';
import { decideMark } from '../judges/mark-edit.judge.mjs';

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const payload = JSON.parse(raw);
      const decision = decideMark({
        input: payload.tool_input ?? {},
        cwd: payload.cwd ?? process.cwd(),
      });
      if (decision.action !== 'mark') return;
      writeFileSync(flagPath(payload.session_id), String(Date.now()));
    } catch { /* fail-open */ }
  });
}
