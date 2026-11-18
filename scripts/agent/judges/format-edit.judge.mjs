#!/usr/bin/env node
// format-edit 裁判层：判断编辑后的文件是否需要排版，纯函数，零副作用。
//
// 【契约】decideFormat({ input, cwd })
//   input —— 文件路径取 input.file_path ?? input.path
//   cwd   —— 项目根目录（用于判定项目外绝对路径）
//   返回 { action: 'format', file } | { action: 'skip' }
// 契约演化原则见 pre-tool-guard.judge.mjs 文件头。
import { extOf, normalizeRel } from '../path-util.mjs';

// eslint 排版集合（与根 lint 命令、lint-staged 的扩展名一致，husky/check-structure.mjs 机器校验三方相等）
export const ESLINT_EXTS = new Set(['.ts', '.tsx', '.mts', '.cts', '.mjs', '.js', '.cjs']);

export function shouldLint(file) {
  return ESLINT_EXTS.has(extOf(file));
}

export function decideFormat({ input, cwd }) {
  const file = input?.file_path ?? input?.path ?? '';
  // 只处理项目内文件：项目外的绝对路径（如 job tmp 目录）不排版——
  // eslint --fix 不应落到仓库之外
  if (file.startsWith('/') && normalizeRel(file, cwd) === file) return { action: 'skip' };
  if (!shouldLint(file)) return { action: 'skip' };
  return { action: 'format', file };
}
