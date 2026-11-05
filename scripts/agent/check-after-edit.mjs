#!/usr/bin/env node
// Stop 门禁：本回合有代码改动时，回合结束前必须通过 lint / typecheck / check:design。
// flag 由 mark-edit 按会话写入（路径约定见 ./session-flag.mjs），本脚本只消费本会话的 flag。
// 防死循环：stop_hook_active=true 表示上轮已拦截过、模型修过仍没过——本轮检查照跑
// （过了照常删 flag 放行），但失败只警告不再拦，避免修不动的存量问题把会话拖进
// 「拦 → 修 → 再拦」循环。
// 结构：判定逻辑（decide）为纯函数供单测；进程协议适配层仅直接执行时激活。
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

import { flagPath } from './session-flag.mjs';

const checks = [['pnpm', ['lint']], ['pnpm', ['typecheck']], ['pnpm', ['check:design']]];

// 判定本回合要不要跑门禁、以什么语义跑：
//   skip    —— 无 flag：本回合没有代码改动，秒退
//   enforce —— 首次触发 Stop：检查失败则 exit 2 拦截（强制修复后再停）
//   warn    —— stop_hook_active（上轮已拦过仍没过）：检查照跑，失败只警告不拦截
export function decide({ flagExists, stopHookActive }) {
  if (!flagExists) return 'skip';
  return stopHookActive ? 'warn' : 'enforce';
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.on('data', (c) => (raw += c));
  process.stdin.on('end', () => {
    try {
      const payload = JSON.parse(raw);
      const flag = flagPath(payload.session_id);
      const mode = decide({
        flagExists: existsSync(flag),
        stopHookActive: payload.stop_hook_active === true,
      });
      if (mode === 'skip') return;

      for (const [cmd, args] of checks) {
        try {
          execFileSync(cmd, args, {
            encoding: 'utf8',
            stdio: 'pipe',
            cwd: payload.cwd ?? process.cwd(),
          });
        } catch (e) {
          // 进程没能启动（退出码缺失，如 pnpm 不在 PATH）：门禁无从执行，fail-open
          // 放行且保留 flag，下轮 Stop 重试；只有退出码非 0 才代表检查真的失败
          if (typeof e.status !== 'number') {
            console.error(`[check-after-edit] 无法执行 ${cmd}（${e.message}），本次门禁跳过`);
            return;
          }
          const out = `${e.stdout ?? ''}${e.stderr ?? ''}`;
          if (mode === 'enforce') {
            console.error(`[check-after-edit] ${cmd} ${args.join(' ')} 未通过：\n${out}`);
            // exitCode 而非 process.exit()：保证 stderr 报告 flush 完再退出
            process.exitCode = 2;
          } else {
            // exit 0 时 stderr 仅 verbose 可见；systemMessage 才会以警告形式展示给用户
            console.log(
              JSON.stringify({
                systemMessage:
                  `[check-after-edit] ${cmd} ${args.join(' ')} 仍未通过；` +
                  '本轮已拦截过一次，为避免死循环放行本次停止，请手动处理遗留问题。',
              }),
            );
            console.error(`[check-after-edit] ${cmd} ${args.join(' ')} 仍未通过：\n${out}`);
          }
          return;
        }
      }
      rmSync(flag, { force: true });
    } catch { /* fail-open */ }
  });
}
