#!/usr/bin/env node
// PostToolUse / SessionStart 钩子（Claude Code adapter）：design 一致性即时校验与报告。
// 原则：只报告，不拦截、不自动修复 —— 发现不一致 → 报告开发者 → 等待确认 → 再落地。
// 协议：stdin 接收工具调用 JSON；退出码 2 = 有报告（stderr 反馈给模型），0 = 无事。
// 判定逻辑在 ../judges/design-watch.judge.mjs（纯函数）；本层负责 stdin 接线、
// 执行实际校验（读文件系统）与报告输出。
// --drift 模式（SessionStart 调用）：无条件全量检查，发现会话外漂移
// （手动修改 / git pull / 切分支）时通过 stdout 报告，始终退出 0。
// 注意 fail-open：脚本自身异常时静默退出 0，避免钩子故障阻塞正常开发。
import { dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { checkDistSync, checkSpecTokensConsistency } from '../../husky/design-consistency.mjs';

import { planPostEdit } from '../judges/design-watch.judge.mjs';

const root = dirname(dirname(dirname(dirname(fileURLToPath(import.meta.url)))));

const ADVICE = [
  '规范处理流程见 packages/design/AGENTS.md「规范修改流程」',
  '（Claude Code 完整操作手册：.claude/skills/design-spec-change/）。核心顺序：',
  '  1. 先改 docs/DESIGN-SPEC.md（App 端差异项同步 DESIGN-SPEC-APP.md）；',
  '  2. 同步受影响的 preview、README 等下游；',
  '  3. 修改 tokens/tokens.json 后运行 pnpm build:tokens 重新生成产物（禁止直接改 dist）；',
  '  4. pnpm check:design 验证全量一致。',
];

function report(issues) {
  console.error(
    '[design-watch] 检测到 design 不一致。请勿自动修复：' +
      '将以下内容报告给开发者，等待其确认后再处理。\n\n' +
      issues.map((i) => `  - ${i}`).join('\n') +
      '\n\n' +
      ADVICE.join('\n'),
  );
  // exitCode 而非 process.exit()：保证 stderr 报告 flush 完再退出
  process.exitCode = 2;
}

function reportHardcodedColors(rel, violations) {
  console.error(
    '[design-watch] 刚写入的内容包含颜色字面值，源码应使用 design token' +
      '（--campus-* 变量或 TS 常量）。请勿自动修复：报告给开发者，' +
      '由开发者决定新增 token（走 packages/design/AGENTS.md「规范修改流程」）' +
      '还是行尾加 // design-allow 豁免。\n\n' +
      violations.map((v) => `  - ${rel}  ${v.label}  ${v.text}`).join('\n'),
  );
  // exitCode 而非 process.exit()：保证 stderr 报告 flush 完再退出
  process.exitCode = 2;
}

function runChecks(scope) {
  const issues = [];
  if (scope.dist) {
    const err = checkDistSync(root);
    if (err) {
      issues.push(
        `tokens 产物与源不同步：\n${err}\n` +
          '    → 若确认源文件无误，修复方式为 pnpm build:tokens 重新生成。',
      );
    }
  }
  if (scope.spec) {
    const err = checkSpecTokensConsistency(root);
    if (err) {
      issues.push(
        `SPEC 与 tokens.json 不一致：\n${err}\n` +
          '    → 不允许绕过 SPEC 直接定义颜色；请先改 DESIGN-SPEC.md 再同步 tokens。',
      );
    }
  }
  return issues;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  // ---------- --drift 模式（SessionStart：发现会话外改动造成的漂移） ----------
  if (process.argv.includes('--drift')) {
    try {
      const issues = runChecks({ dist: true, spec: true });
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
  } else {
    // ---------- PostToolUse 模式 ----------
    let raw = '';
    process.stdin.on('data', (c) => (raw += c));
    process.stdin.on('end', () => {
      try {
        const payload = JSON.parse(raw);
        const plan = planPostEdit({
          input: payload.tool_input ?? {},
          cwd: payload.cwd ?? process.cwd(),
        });

        if (plan.action === 'report-colors') {
          reportHardcodedColors(plan.rel, plan.violations);
          return;
        }
        if (plan.action === 'run-checks') {
          const issues = runChecks(plan.scope);
          if (issues.length) report(issues);
        }
      } catch {
        // fail-open
      }
    });
  }
}
