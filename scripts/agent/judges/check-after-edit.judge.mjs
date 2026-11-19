#!/usr/bin/env node
// check-after-edit 裁判层：判定本回合要不要跑门禁、以什么语义跑，纯函数，零副作用。
//
// 【契约】decide({ flagExists, stopHookActive })
//   flagExists     —— 本会话是否存在「本回合有改动」标记（由 adapter 查文件系统后传入）
//   stopHookActive —— 宿主是否处于「上轮已被 Stop 钩子拦截」状态
//   返回 'skip' | 'enforce' | 'warn'
// 契约演化原则见 pre-tool-guard.judge.mjs 文件头。

// 门禁检查项：本回合有代码改动时，回合结束前必须全部通过
export const CHECKS = [['pnpm', ['lint']], ['pnpm', ['typecheck']], ['pnpm', ['check:design']]];

//   skip    —— 无 flag：本回合没有代码改动，秒退
//   enforce —— 首次触发 Stop：检查失败则拦截（强制修复后再停）
//   warn    —— stop_hook_active（上轮已拦过仍没过）：检查照跑，失败只警告不拦截（防死循环）
export function decide({ flagExists, stopHookActive }) {
  if (!flagExists) return 'skip';
  return stopHookActive ? 'warn' : 'enforce';
}
