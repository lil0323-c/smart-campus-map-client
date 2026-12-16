#!/usr/bin/env node
// SessionStart 钩子（Claude Code adapter）：design 漂移检测。
// 无条件全量检查（无判定分支，故无 judge 层），发现会话外漂移
// （手动修改 / git pull / 切分支）时通过 stdout 报告，始终退出 0。
// 只报告，不拦截、不自动修复 —— 发现不一致 → 报告开发者 → 等待确认 → 再落地；
// 写入时的硬门禁是 check:design（pre-commit / pre-push / CI）。
// 注意 fail-open：脚本自身异常时静默退出 0，避免钩子故障阻塞正常开发。
import { dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { checkDistSync, checkSpecTokensConsistency } from '../../husky/design-consistency.mjs';

const root = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain && process.argv.includes('--drift')) {
  try {
    const issues = [];
    const distErr = checkDistSync(root);
    if (distErr) {
      issues.push(
        `tokens 产物与源不同步：\n${distErr}\n` +
          '    → 若确认源文件无误，修复方式为 pnpm build:tokens 重新生成。',
      );
    }
    const specErr = checkSpecTokensConsistency(root);
    if (specErr) {
      issues.push(
        `SPEC 与 tokens.json 不一致：\n${specErr}\n` +
          '    → 不允许绕过 SPEC 直接定义颜色；请先改 DESIGN-SPEC.md 再同步 tokens。',
      );
    }
    if (issues.length) {
      console.log(
        '[design-watch] 会话开始时发现 design 漂移（可能来自手动修改 / git pull / 切分支），' +
          '请报告给开发者，等待确认后再处理：\n' +
          issues.map((i) => `  - ${i}`).join('\n'),
      );
    }
  } catch {
    // fail-open
  }
}
