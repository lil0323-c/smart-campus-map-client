#!/usr/bin/env node
// notify-task-completed 裁判层：从任务完成 payload 提取通知内容，纯函数，零副作用。
//
// 【契约】extractTaskInfo(input)
//   input —— 任务完成事件的对象（字段多级取值，兼容不同任务来源：
//             主会话任务 / 子 agent / 后台任务的 payload 结构可能不同）
//   返回 { subject, description }（subject 兜底 '任务'，description 可为 null）
// buildMessage({ subject, description }) → 通知正文字符串
// 契约演化原则见 pre-tool-guard.judge.mjs 文件头。

/** 从不同 agent 的 payload 结构中提取任务名与描述 */
export function extractTaskInfo(input) {
  const pick = (...keys) => {
    for (const key of keys) {
      const v = key.split('.').reduce((o, k) => o?.[k], input);
      if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return null;
  };
  return {
    subject: pick('task_subject', 'task.subject', 'subject') ?? '任务',
    description: pick('task_description', 'task.description', 'description'),
  };
}

/** 通知正文：subject 一行 + 描述一行（描述缺失或与 subject 重复时省略），均截断防爆长 */
export function buildMessage({ subject, description }) {
  const lines = [`${subject.slice(0, 80)} 已完成`];
  if (description && description !== subject) lines.push(description.slice(0, 120));
  return lines.join('\n');
}
