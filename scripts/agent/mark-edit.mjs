#!/usr/bin/env node
// PostToolUse：编辑后按会话标记「本回合有代码改动」（供 Stop 门禁 check-after-edit 判断是否跑验证）。
// 职责单一：只打标记。排版由同目录 format-edit.mjs 负责。
// 结构：判定逻辑（shouldMark）为纯函数供单测；进程协议适配层仅直接执行时激活。
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { flagPath } from './session-flag.mjs';
import { extOf, normalizeRel } from './path-util.mjs';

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

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const payload = JSON.parse(raw);
      const input = payload.tool_input ?? {};
      const file = input.file_path ?? input.path ?? '';
      // 只处理项目内文件：项目外的绝对路径（如 job tmp 目录）不标记，
      // 否则仓库外的编辑会误触发回合门禁
      const cwd = payload.cwd ?? process.cwd();
      if (file.startsWith('/') && normalizeRel(file, cwd) === file) return;
      if (!shouldMark(file)) return;
      writeFileSync(flagPath(payload.session_id), String(Date.now()));
    } catch { /* fail-open */ }
  });
}
