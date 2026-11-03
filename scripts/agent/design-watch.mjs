#!/usr/bin/env node
// PostToolUse 钩子：AI 修改 design 相关文件后立即校验一致性并报告；
// 源码写入颜色字面值时即时提醒。
// 原则：只报告，不拦截、不自动修复 —— 发现不一致 → 报告开发者 → 等待确认 → 再落地。
// 协议：stdin 接收工具调用 JSON；退出码 2 = 有报告（stderr 反馈给模型），0 = 无事。
// 触发范围（其余文件秒退，保证开销可忽略）：
//   packages/design/tokens/tokens.json
//   packages/design/tokens/build.mjs
//   packages/design/docs/DESIGN-SPEC.md / DESIGN-SPEC-APP.md
//   packages/web-shared/tokens/dist/**
//   packages/web-shared/tokens/scripts/build.mjs（封装出口，改动影响产物去向）
//     —— 以上触发产物同步 / SPEC 一致性校验
//   源码目录（SCAN_DIRS，见 design-consistency.mjs）下的 .ts/.tsx/.css
//     —— 扫描本次写入的内容（Edit 的 new_string / Write 的 content），
//        含写死色值（hex / 颜色函数 / CSS 颜色关键字）时即时提醒改用 token
//        （// design-allow 行豁免）；
//        这是写入瞬间的提示层，硬门禁仍是回合结束与提交时的 check:design
// 另有 --drift 模式（SessionStart 调用）：无条件全量检查，发现会话外漂移
// （手动修改 / git pull / 切分支）时通过 stdout 报告，始终退出 0。
//
// 注意 fail-open：脚本自身异常时静默退出 0，避免钩子故障阻塞正常开发。
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDistSync, checkSpecTokensConsistency, findHardcodedColors, SCAN_DIRS, SCAN_EXTS } from '../husky/design-consistency.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

const ADVICE = [
  '规范处理流程（packages/design/AGENTS.md）：',
  '  1. 先改 docs/DESIGN-SPEC.md（App 端差异项同步 DESIGN-SPEC-APP.md）；',
  '  2. 同步受影响的 preview HTML 与 README；',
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
  process.exit(2);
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
  process.exit(0);
}

// 取本次写入的文本：Write 的 content / Edit 的 new_string / MultiEdit 的各 edits
function writtenContent(input) {
  if (typeof input.content === 'string') return input.content;
  if (typeof input.new_string === 'string') return input.new_string;
  if (Array.isArray(input.edits)) {
    return input.edits.map((e) => e?.new_string ?? '').join('\n');
  }
  return '';
}

function reportHardcodedColors(rel, violations) {
  console.error(
    '[design-watch] 刚写入的内容包含颜色字面值，源码应使用 design token' +
      '（--campus-* 变量或 TS 常量）。请勿自动修复：报告给开发者，' +
      '由开发者决定新增 token（走 packages/design/AGENTS.md 的 SPEC 流程）' +
      '还是行尾加 // design-allow 豁免。\n\n' +
      violations.map((v) => `  - ${rel}  ${v.label}  ${v.text}`).join('\n'),
  );
  process.exit(2);
}

// ---------- PostToolUse 模式 ----------
let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(raw);
    const input = payload.tool_input ?? {};
    const cwd = payload.cwd ?? process.cwd();
    const rawPath = input.file_path ?? '';
    const rel = rawPath.startsWith(cwd) ? rawPath.slice(cwd.length).replace(/^\//, '') : rawPath;

    const isTokens = rel === 'packages/design/tokens/tokens.json';
    const isBuild = rel === 'packages/design/tokens/build.mjs';
    const isDist = rel.startsWith('packages/web-shared/tokens/dist/');
    const isWrapper = rel === 'packages/web-shared/tokens/scripts/build.mjs';
    const isSpec = /^packages\/design\/docs\/DESIGN-SPEC(-APP)?\.md$/.test(rel);
    const isSrc =
      SCAN_EXTS.has(rel.slice(rel.lastIndexOf('.'))) &&
      SCAN_DIRS.some((d) => rel.startsWith(d + '/'));
    if (!isTokens && !isBuild && !isDist && !isWrapper && !isSpec && !isSrc) process.exit(0);

    if (isSrc) {
      const content = writtenContent(input);
      const violations = content ? findHardcodedColors(content.split('\n')) : [];
      if (violations.length) reportHardcodedColors(rel, violations);
      process.exit(0);
    }

    const issues = runChecks({
      dist: isTokens || isBuild || isDist || isWrapper,
      spec: isTokens || isSpec,
    });
    if (issues.length) report(issues);
  } catch {
    // fail-open
  }
  process.exit(0);
});
