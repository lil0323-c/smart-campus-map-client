#!/usr/bin/env node
// TaskCompleted 钩子（Claude Code adapter）：任务完成时弹系统通知（跨平台，基于 node-notifier）。
//
// 判定逻辑在 ../judges/notify-task-completed.judge.mjs（纯函数）；本层负责 stdin 接线与
// 通知发送。解析结果打印到 stdout 便于在会话中确认。
// - macOS 优先用 brew 安装的原生 terminal-notifier（node-notifier 自带的是 Intel 版，
//   无 Rosetta 的 M 系机器跑不了），失败时兜底 osascript
// - Windows 用自带的 SnoreToast，Linux 用系统 notify-send
// - 无论通知成败都以 exit 0 结束，绝不阻塞 TaskCompleted 流程
// - 测试用：NOTIFY_TASK_COMPLETED_DISABLE=1 时只解析打印、不发真实通知
import { NotificationCenter } from 'node-notifier';
import { existsSync } from 'node:fs';
import { execSync, execFile } from 'node:child_process';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

import { extractTaskInfo, buildMessage } from '../judges/notify-task-completed.judge.mjs';

function buildNotifier() {
  if (os.type() !== 'Darwin') return null; // Windows / Linux 由调用方用 node-notifier 默认实例
  // macOS：优先 brew 安装的原生 terminal-notifier
  try {
    const p = execSync('command -v terminal-notifier', { encoding: 'utf8' }).trim();
    if (p && existsSync(p)) return new NotificationCenter({ customPath: p });
  } catch {
    // 未安装则回退到 node-notifier 自带二进制（Intel Mac / 有 Rosetta 时可用）
  }
  return new NotificationCenter();
}

/** macOS 终极兜底：osascript（系统自带，零安装） */
function macosFallback(message) {
  execFile('osascript', [
    '-e',
    `display notification ${JSON.stringify(message)} with title "Claude Code" sound name "Glass"`,
  ]);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  let raw = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (raw += chunk));
  process.stdin.on('end', async () => {
    try {
      let input = {};
      try {
        input = JSON.parse(raw);
      } catch {
        // stdin 不是合法 JSON 时用默认值，不影响通知
      }

      const info = extractTaskInfo(input);
      const message = buildMessage(info);
      // 输出解析结果，便于在会话 / 日志中确认取值是否正确
      console.log(`[notify-task-completed] subject=${info.subject} description=${info.description ?? '(无)'}`);

      // 测试 / 调试模式：只解析打印，不发真实通知
      if (process.env.NOTIFY_TASK_COMPLETED_DISABLE === '1') process.exit(0);

      const notifier = os.type() === 'Darwin' ? buildNotifier() : (await import('node-notifier')).default;
      notifier.notify(
        { title: 'Claude Code', message, sound: os.type() === 'Darwin' ? 'Glass' : true, wait: false },
        (err) => {
          if (err) {
            process.stderr.write(`notify failed: ${err.message}\n`);
            if (os.type() === 'Darwin') macosFallback(message);
          }
          process.exit(0);
        },
      );
    } catch (err) {
      // 任何意外都不阻塞钩子流程
      process.stderr.write(`notify-task-completed error: ${err?.message}\n`);
      process.exit(0);
    }
  });
}
