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
//   源码目录（SCAN_DIRS，见 design-consistency.mjs）下的 .ts/.tsx/.css/.less/.scss/.sass
//     —— 扫描本次写入的内容（Edit 的 new_string / Write 的 content），
//        含写死色值（hex / 颜色函数 / CSS 颜色关键字）时即时提醒改用 token
//        （// design-allow 行豁免）；
//        这是写入瞬间的提示层，硬门禁仍是回合结束与提交时的 check:design
// 另有 --drift 模式（SessionStart 调用）：无条件全量检查，发现会话外漂移
// （手动修改 / git pull / 切分支）时通过 stdout 报告，始终退出 0。
//
// 结构：文件分类（classify）等判定为纯函数供单测；进程协议适配层仅直接执行时激活。
// 注意 fail-open：脚本自身异常时静默退出 0，避免钩子故障阻塞正常开发。
import { dirname } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { checkDistSync, checkSpecTokensConsistency, findHardcodedColors, SCAN_DIRS, SCAN_EXTS } from '../husky/design-consistency.mjs';

import { extOf, normalizeRel } from './path-util.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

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

// 文件分类：决定本次编辑触发哪类检查（或不触发）。纯函数，供单测直接调用
export function classify(rel) {
  return {
    tokens: rel === 'packages/design/tokens/tokens.json',
    build: rel === 'packages/design/tokens/build.mjs',
    dist: rel.startsWith('packages/web-shared/tokens/dist/'),
    wrapper: rel === 'packages/web-shared/tokens/scripts/build.mjs',
    spec: /^packages\/design\/docs\/DESIGN-SPEC(-APP)?\.md$/.test(rel),
    src: SCAN_EXTS.has(extOf(rel)) && SCAN_DIRS.some((d) => rel.startsWith(d + '/')),
  };
}

// 取本次写入的文本：Write 的 content / Edit 的 new_string / MultiEdit 的各 edits
export function writtenContent(input) {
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
      '由开发者决定新增 token（走 packages/design/AGENTS.md「规范修改流程」）' +
      '还是行尾加 // design-allow 豁免。\n\n' +
      violations.map((v) => `  - ${rel}  ${v.label}  ${v.text}`).join('\n'),
  );
  // exitCode 而非 process.exit()：保证 stderr 报告 flush 完再退出
  process.exitCode = 2;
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
        const input = payload.tool_input ?? {};
        const rel = normalizeRel(input.file_path ?? input.path ?? '', payload.cwd ?? process.cwd());
        const kind = classify(rel);

        const watched = kind.tokens || kind.build || kind.dist || kind.wrapper || kind.spec || kind.src;
        if (!watched) return;

        if (kind.src) {
          const content = writtenContent(input);
          const violations = content ? findHardcodedColors(content.split('\n')) : [];
          if (violations.length) reportHardcodedColors(rel, violations);
          return;
        }

        const issues = runChecks({
          dist: kind.tokens || kind.build || kind.dist || kind.wrapper,
          spec: kind.tokens || kind.spec,
        });
        if (issues.length) report(issues);
      } catch {
        // fail-open
      }
    });
  }
}
