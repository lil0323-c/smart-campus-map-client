#!/usr/bin/env node
// pre-tool-guard 的行为单测：进程内跑 judge 的 evaluate（契约形状入参）做全量用例；
// 少量子进程用例验证 claude adapter 的协议层（stdin 解析 / exit 2 / ask JSON / fail-open）。
// 改判定规则或协议行为必须同步改本测试。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { spawnSync } from 'node:child_process';
import { expect, test } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { evaluate } from './pre-tool-guard.judge.mjs';

const CWD = '/repo';
const ADAPTER = join(dirname(fileURLToPath(import.meta.url)), '../claude/pre-tool-guard.mjs');

// judge 入参：契约形状（Claude payload 拍平后）
const edit = (file_path) => ({ tool: 'Edit', input: { file_path }, cwd: CWD });
const bash = (command) => ({ tool: 'Bash', input: { command }, cwd: CWD });

function assertActions(cases, action) {
  for (const [label, payload] of cases) {
    expect(evaluate(payload).action, label).toBe(action);
  }
}

test('规则2：确认集文件 Edit/Write 通道弹确认', () => {
  assertActions(
    [
      ['scripts 根目录脚本（模式覆盖）', edit('scripts/x.mjs')],
      ['scripts/agent 脚本', edit('scripts/agent/claude/pre-tool-guard.mjs')],
      ['scripts/husky 脚本', edit('scripts/husky/check-design.mjs')],
      ['深层嵌套脚本', edit('scripts/a/b/c.mjs')],
      ['husky 钩子', edit('.husky/pre-commit')],
      ['根 AGENTS.md', edit('AGENTS.md')],
      ['子目录 AGENTS.md', edit('packages/design/AGENTS.md')],
      ['settings.json', edit('.claude/settings.json')],
      ['settings.local.json', edit('.claude/settings.local.json')],
      ['绝对路径归一化（cwd 前缀剥离）', edit(`${CWD}/scripts/agent/judges/pre-tool-guard.judge.mjs`)],
    ],
    'ask',
  );
});

test('规则2：MultiEdit 与 Edit 同口径', () => {
  expect(evaluate({ tool: 'MultiEdit', input: { file_path: 'AGENTS.md' }, cwd: CWD }).action).toBe('ask');
});

test('cwd 带尾斜杠时归一化仍成立', () => {
  expect(evaluate({ tool: 'Edit', input: { file_path: '/repo/scripts/x.mjs' }, cwd: '/repo/' }).action).toBe('ask');
});

test('规则1：其余文件默认放开', () => {
  assertActions(
    [
      ['scripts 下的文档', edit('scripts/README.md')],
      ['scripts 下的机制文档', edit('scripts/AGENT-HOOKS.md')],
      ['scripts 下的非 mjs 脚本', edit('scripts/agent/deploy.sh')],
      ['.claude 下非 settings 文件', edit('.claude/skills/design-spec-change/SKILL.md')],
      ['.claude 下 settings 前缀但非 json', edit('.claude/settings.json.bak')],
      ['design 源文件', edit('packages/design/tokens/tokens.json')],
      ['业务源码', edit('sites/web/src/main.tsx')],
      ['工具链配置', edit('tsconfig.json')],
      ['.gitignore', edit('.gitignore')],
      ['cwd 黏连前缀路径不误切（/reposcripts 不是 /repo 内）', edit('/reposcripts/x.mjs')],
      ['测试文件 .test.mjs（验证产物，放开）', edit('scripts/agent/judges/pre-tool-guard.judge.test.mjs')],
      ['深层测试文件', edit('scripts/husky/check-design.test.mjs')],
    ],
    'allow',
  );
});

test('规则2：Bash 通道写确认集路径弹确认', () => {
  assertActions(
    [
      ['重定向写 mjs', bash('echo x > scripts/agent/claude/pre-tool-guard.mjs')],
      ['sed -i 改 husky 钩子', bash("sed -i '' s/a/b/ .husky/pre-commit")],
      ['cp 覆盖 settings', bash('cp /tmp/x .claude/settings.json')],
      ['追加重定向 AGENTS.md', bash('echo x >> AGENTS.md')],
      ['tee 写 husky 脚本', bash('cat a | tee scripts/husky/x.mjs')],
      ['mv 到确认路径', bash('mv /tmp/a scripts/x.mjs')],
    ],
    'ask',
  );
});

test('规则4：Bash 只读或写普通路径放行（含已知误报边界）', () => {
  assertActions(
    [
      ['只读 ls', bash('ls scripts/agent/')],
      ['只读 cat（无写操作符）', bash('cat scripts/agent/claude/pre-tool-guard.mjs')],
      ['写 scripts 下的文档', bash('echo x > scripts/README.md')],
      ['写测试文件 .test.mjs', bash('echo x > scripts/agent/x.test.mjs')],
      ['读产物区（无写操作符）', bash('grep color packages/web-shared/tokens/dist/index.css')],
    ],
    'allow',
  );
  // 已知误报：cp 从确认路径读出也会弹确认（judge 文件头注释规则4已声明，锁定该行为）
  expect(evaluate(bash('cp scripts/a.mjs /tmp/')).action).toBe('ask');
});

test('规则2 回归：Bash 通道 ./ 前缀目标正常命中', () => {
  assertActions(
    [
      ['./ 前缀写 mjs', bash('echo x > ./scripts/agent/claude/pre-tool-guard.mjs')],
      ['./ 前缀覆盖 AGENTS.md', bash('cp a ./AGENTS.md')],
      ['./ 前缀写 husky 钩子', bash('echo x > ./.husky/pre-commit')],
      ['./ 前缀写 settings', bash('echo x > ./.claude/settings.json')],
    ],
    'ask',
  );
  // ./ 前缀同样不能绕过产物区硬拦
  expect(evaluate(bash('echo x > ./packages/web-shared/tokens/dist/x.css')).action).toBe('deny');
});

test('规则2 回归：Bash 通道边界——目标前必须是空白/引号/重定向等，词中命中不弹确认', () => {
  assertActions(
    [
      ['词中 AGENTS.md', bash('echo x > /tmp/MYAGENTS.md')],
      ['词中 .husky 后缀', bash('echo x > /tmp/a.husky')],
      ['词中 .claude 前缀', bash('echo x > /tmp/foo.claude/settings.json')],
      ['settings 衍生文件（.bak 收尾不一致）', bash('echo x > .claude/settings.json.bak')],
      ['AGENTS 衍生文件', bash('echo x > AGENTS.md.bak')],
    ],
    'allow',
  );
});

test('规则3：产物区禁写（两通道硬拦）', () => {
  assertActions(
    [
      ['Edit 产物', edit('packages/web-shared/tokens/dist/index.css')],
      ['绝对路径 Edit 产物', edit(`${CWD}/packages/web-shared/tokens/dist/tokens.ts`)],
      ['Bash cp 进产物区', bash('cp a packages/web-shared/tokens/dist/x.css')],
      ['Bash 重定向进产物区', bash('echo x > packages/web-shared/tokens/dist/x.css')],
    ],
    'deny',
  );
});

test('规则5 R3：钩子绕过特征硬拦', () => {
  assertActions(
    [
      ['--no-verify', bash('git commit --no-verify -m x')],
      ['core.hooksPath', bash('git config core.hooksPath /tmp/x')],
      ['改 .git/hooks', bash('rm .git/hooks/pre-commit')],
      ['HUSKY=0', bash('HUSKY=0 git commit -m x')],
    ],
    'deny',
  );
});

test('规则5 R4：高危 rm -rf 硬拦，正常清理放行', () => {
  assertActions(
    [
      ['根目录', bash('rm -rf /')],
      ['家目录', bash('rm -rf ~')],
      ['项目根（.）', bash('rm -rf .')],
      ['$HOME', bash('rm -rf $HOME')],
      ['通配符', bash('rm -rf *')],
    ],
    'deny',
  );
  assertActions([['正常清理 ./dist', bash('rm -rf ./dist')]], 'allow');
});

test('非文件/Bash 工具（如 Read）一律放行', () => {
  expect(evaluate({ tool: 'Read', input: { file_path: 'AGENTS.md' }, cwd: CWD }).action).toBe('allow');
});

test('兜底：缺参/畸形输入走默认值，不误拦；file_path 缺省时回退 input.path 判定仍生效', () => {
  expect(evaluate({ tool: 'Bash', input: undefined, cwd: CWD }).action).toBe('allow'); // input ?? {}
  expect(evaluate({ tool: 'Bash', input: {}, cwd: CWD }).action).toBe('allow'); // command ?? ''
  expect(evaluate({ tool: 'Edit', input: undefined, cwd: CWD }).action).toBe('allow'); // input ?? {}
  expect(evaluate({ tool: 'Edit', input: {}, cwd: CWD }).action).toBe('allow'); // file_path ?? path ?? ''
  expect(evaluate({ tool: 'Edit', input: { path: 'AGENTS.md' }, cwd: CWD }).action).toBe('ask'); // 回退 input.path
});

// —— 协议层（子进程）：验证 claude adapter 的 stdin/exit/stdout 契约 ——

function runHook(payload) {
  return spawnSync('node', [ADAPTER], {
    input: typeof payload === 'string' ? payload : JSON.stringify(payload),
    encoding: 'utf8',
  });
}

// adapter 入参：Claude 原始 payload 形状
const claudeEdit = (file_path) => ({ tool_name: 'Edit', tool_input: { file_path }, cwd: CWD });

test('协议：ask 决定以 hookSpecificOutput JSON 输出且 exit 0', () => {
  const r = runHook(claudeEdit('scripts/agent/claude/pre-tool-guard.mjs'));
  expect(r.status).toBe(0);
  const out = JSON.parse(r.stdout);
  expect(out.hookSpecificOutput.hookEventName).toBe('PreToolUse');
  expect(out.hookSpecificOutput.permissionDecision).toBe('ask');
  expect(out.hookSpecificOutput.permissionDecisionReason.length > 0).toBeTruthy();
});

test('协议：deny 决定写 stderr 且 exit 2', () => {
  const r = runHook(claudeEdit('packages/web-shared/tokens/dist/index.css'));
  expect(r.status).toBe(2);
  expect(r.stderr).toMatch(/拦截/);
});

test('协议：allow 无输出且 exit 0', () => {
  const r = runHook(claudeEdit('scripts/README.md'));
  expect(r.status).toBe(0);
  expect(r.stdout).toBe('');
});

test('协议：畸形 JSON fail-open（exit 0 不阻塞开发）', () => {
  const r = runHook('not a json');
  expect(r.status).toBe(0);
});
