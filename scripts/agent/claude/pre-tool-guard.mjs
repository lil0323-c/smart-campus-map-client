#!/usr/bin/env node
// PreToolUse 钩子（Claude Code adapter）：stdin 协议接线 + 结论翻译，判定逻辑在
// ../judges/pre-tool-guard.judge.mjs（纯函数，契约见其文件头注释）。
// 协议（Claude Code 钩子约定）：宿主执行本脚本时经 stdin 传入本次工具调用 JSON
//   （tool_name / tool_input / cwd，样例见测试文件）。退出码：2 = 拦截（stderr 反馈给模型）；
//   1 = 脚本自身异常（Node 默认退出，非阻断；fail-open——勿为「规范」改成 exit 2，否则一次
//   脚本 bug 会锁死全会话工具调用）；0 = 无强制意见——stdout 空则交权限系统正常流程，
//   有输出则必须是 hookSpecificOutput JSON（本钩子只产出 permissionDecision: "ask"）。
// --describe 输出机器可读的规则清单，供 scripts/husky/check-confirm-set.mjs 做三处一致性比对。
import { pathToFileURL } from 'node:url';

import { evaluate, DESCRIBE } from '../judges/pre-tool-guard.judge.mjs';

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  if (process.argv.includes('--describe')) {
    console.log(JSON.stringify(DESCRIBE));
  } else {
    let raw = '';
    // stdin 消费：数据是分批流进来的，'data' 逐批攒，'end'（Claude Code 主程序写完并关闭管道）才触发处理
    process.stdin.on('data', (chunk) => (raw += chunk));
    process.stdin.on('end', () => {
      // 此刻 raw 才是完整的工具调用 JSON，此前解析可能只拿到半截。
      // 用 process.exitCode 而非 process.exit()：管道输出是异步的，exit() 会丢弃
      // 缓冲区里未 flush 的数据——ask JSON 被截断会被宿主当成「无意见」静默放行；
      // 赋值后事件循环自然排空退出，输出保证写完
      try {
        const payload = JSON.parse(raw);
        // 拍平为契约形状：{ tool, input, cwd }（契约见 judge 文件头注释）
        const decision = evaluate({
          tool: payload.tool_name ?? payload.toolName ?? '',
          input: payload.tool_input ?? payload.toolInput ?? {},
          cwd: payload.cwd ?? process.cwd(),
        });
        if (decision.action === 'deny') {
          console.error(decision.reason);
          process.exitCode = 2;
          return;
        }
        if (decision.action === 'ask') {
          console.log(
            JSON.stringify({
              hookSpecificOutput: {
                hookEventName: 'PreToolUse',
                permissionDecision: 'ask',
                permissionDecisionReason: decision.reason,
              },
            }),
          );
        }
      } catch {
        // fail-open：JSON 解析失败等异常不阻塞开发
      }
    });
  }
}
