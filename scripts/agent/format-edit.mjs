#!/usr/bin/env node
// PostToolUse：编辑后自动排版（与 lint-staged 同策略：--fix-type layout 只修排版不动逻辑）。
// 职责单一：只排版。
// 结构：判定逻辑（shouldLint）为纯函数供单测；进程协议适配层仅直接执行时激活。
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

import { extOf, normalizeRel } from './path-util.mjs';

// eslint 排版集合（与根 lint 命令、lint-staged 的扩展名一致，husky/check-structure.mjs 机器校验三方相等）
export const ESLINT_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js', '.cjs']);

export function shouldLint(file) {
  return ESLINT_EXTS.has(extOf(file));
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const payload = JSON.parse(raw);
      const input = payload.tool_input ?? {};
      const file = input.file_path ?? input.path ?? '';
      // 只处理项目内文件：项目外的绝对路径（如 job tmp 目录）不排版——
      // eslint --fix 不应落到仓库之外
      const cwd = payload.cwd ?? process.cwd();
      if (file.startsWith('/') && normalizeRel(file, cwd) === file) return;
      if (!shouldLint(file)) return;
      try {
        execFileSync('pnpm', ['exec', 'eslint', '--fix', '--fix-type', 'layout', file], { stdio: 'ignore' });
      } catch { /* 排版失败不阻塞，lint 门禁兜底 */ }
    } catch { /* fail-open */ }
  });
}
