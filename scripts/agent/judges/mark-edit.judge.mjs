#!/usr/bin/env node
// mark-edit 裁判层：判断编辑后的文件是否需要打「本回合有改动」标记，纯函数，零副作用。
//
// 【契约】decideMark({ input, cwd })
//   input —— 文件路径取 input.file_path ?? input.path
//   cwd   —— 项目根目录（用于判定项目外绝对路径）
//   返回 { action: 'mark' } | { action: 'skip' }
// 契约演化原则见 pre-tool-guard.judge.mjs 文件头。
import { extOf, normalizeRel } from '../path-util.mjs';

// flag 触发集合：
//   .ts/.tsx/.mts/.cts/.mjs/.js/.cjs —— 代码改动须过 lint / typecheck 门禁
//     （与根 lint 命令的 --ext 列表同步，husky/check-structure.mjs 会机器校验）；
//   .json —— tokens.json 等改动须触发 Stop 门禁的 check:design；
//   .css/.less/.scss/.sass —— check:design 的写死色值扫描覆盖
//     （见 design-consistency.mjs SCAN_EXTS；新增样式文件类型时两边同步，
//     husky/check-structure.mjs 会机器校验 FLAG_EXTS ⊇ SCAN_EXTS）；
//   md / html 等无对应门禁的类型不触发（门禁跑了也查不到东西）
export const FLAG_EXTS = new Set([
  '.ts', '.tsx', '.mts', '.cts', '.mjs', '.js', '.cjs',
  '.json',
  '.css', '.less', '.scss', '.sass',
]);

export function shouldMark(file) {
  return FLAG_EXTS.has(extOf(file));
}

export function decideMark({ input, cwd }) {
  const file = input?.file_path ?? input?.path ?? '';
  // 只处理项目内文件：项目外的绝对路径（如 job tmp 目录）不标记，
  // 否则仓库外的编辑会误触发回合门禁
  if (file.startsWith('/') && normalizeRel(file, cwd) === file) return { action: 'skip' };
  if (!shouldMark(file)) return { action: 'skip' };
  return { action: 'mark' };
}
