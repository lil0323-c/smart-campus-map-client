#!/usr/bin/env node
// notify-task-completed 的行为单测：judge 的 extractTaskInfo 多级取值、buildMessage 组装
// （描述省略 / 截断）+ claude adapter 协议层（exit 0、stdout 诊断、DISABLE 开关不发真实通知）。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { extractTaskInfo, buildMessage } from './notify-task-completed.judge.mjs';

const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), '../claude/notify-task-completed.mjs');

// —— extractTaskInfo：多级取值 ——

test('extractTaskInfo：标准 TaskCompleted payload', () => {
  const info = extractTaskInfo({ task_subject: '重构登录模块', task_description: '迁到 JWT' });
  assert.equal(info.subject, '重构登录模块');
  assert.equal(info.description, '迁到 JWT');
});

test('extractTaskInfo：嵌套 task 结构（其他 agent 可能的格式）', () => {
  const info = extractTaskInfo({ task: { subject: '生成接口文档', description: '输出 markdown' } });
  assert.equal(info.subject, '生成接口文档');
  assert.equal(info.description, '输出 markdown');
});

test('extractTaskInfo：别名键 subject / description', () => {
  const info = extractTaskInfo({ subject: '扫描安全漏洞', description: '全仓依赖扫描' });
  assert.equal(info.subject, '扫描安全漏洞');
  assert.equal(info.description, '全仓依赖扫描');
});

test('extractTaskInfo：缺省与空值兜底', () => {
  assert.deepEqual(extractTaskInfo({}), { subject: '任务', description: null });
  assert.deepEqual(extractTaskInfo(null), { subject: '任务', description: null });
  assert.deepEqual(extractTaskInfo(undefined), { subject: '任务', description: null });
  assert.equal(extractTaskInfo({ task_subject: '  ', task_description: '' }).subject, '任务');
  assert.equal(extractTaskInfo({ task_subject: '  ', task_description: '' }).description, null);
});

test('extractTaskInfo：取值优先级 task_subject 高于嵌套与别名', () => {
  const info = extractTaskInfo({ task_subject: 'A', task: { subject: 'B' }, subject: 'C' });
  assert.equal(info.subject, 'A');
});

// —— buildMessage：正文组装 ——

test('buildMessage：subject + 描述两行', () => {
  assert.equal(
    buildMessage({ subject: '重构登录模块', description: '迁到 JWT' }),
    '重构登录模块 已完成\n迁到 JWT',
  );
});

test('buildMessage：无描述或描述与 subject 重复时只有一行', () => {
  assert.equal(buildMessage({ subject: '跑全量测试', description: null }), '跑全量测试 已完成');
  assert.equal(buildMessage({ subject: '清理缓存', description: '清理缓存' }), '清理缓存 已完成');
});

test('buildMessage：超长截断（subject 80 / 描述 120）', () => {
  const long = '长'.repeat(200);
  const msg = buildMessage({ subject: long, description: long + '尾' });
  const [line1, line2] = msg.split('\n');
  assert.equal(line1, `${'长'.repeat(80)} 已完成`);
  assert.equal(line2.length, 120);
});

// —— 协议层（子进程，claude adapter；DISABLE 开关避免真实通知） ——

function runHook(stdin) {
  return spawnSync('node', [ADAPTER], {
    input: stdin,
    encoding: 'utf8',
    env: { ...process.env, NOTIFY_TASK_COMPLETED_DISABLE: '1' },
  });
}

test('协议：标准 payload exit 0，stdout 打印解析结果', () => {
  const r = runHook(JSON.stringify({ task_subject: '重构登录模块', task_description: '迁到 JWT' }));
  assert.equal(r.status, 0);
  assert.match(r.stdout, /subject=重构登录模块/);
  assert.match(r.stdout, /description=迁到 JWT/);
});

test('协议：非法 JSON / 空 stdin 不报错，兜底「任务」', () => {
  for (const stdin of ['not json{{', '']) {
    const r = runHook(stdin);
    assert.equal(r.status, 0, `stdin=${JSON.stringify(stdin)}`);
    assert.match(r.stdout, /subject=任务/);
  }
});
