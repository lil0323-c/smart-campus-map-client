#!/usr/bin/env node
// 分支命名校验（AGENTS.md「分支与提交规范」）：master/main 或 feature/ bugfix/ hotfix/ chore/ docs/ refactor/ 前缀
// 被 .husky/pre-commit 与 .husky/pre-push 共用
// detached HEAD（rebase / cherry-pick / 检出历史提交）时不在任何分支上，
// 命名检查无从适用，静默放行而非报错阻断
// 结构：BRANCH_RE 导出供单测；主流程仅直接执行时激活
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

export const BRANCH_RE = /^(master|main|(feature|bugfix|hotfix|chore|docs|refactor)\/.+)$/;

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
// 主流程由子进程协议用例覆盖（spawnSync 进程边界外 V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
if (isMain) {
  let branch = null;
  try {
    // stderr 一并 pipe：detached HEAD 的 fatal 输出不应污染钩子日志
    branch = execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch {
    // detached HEAD / 非 git 环境：不在分支上，命名检查无从适用
  }

  if (branch !== null && !BRANCH_RE.test(branch)) {
    console.error(
      `✗ 分支名 '${branch}' 不符合规范：应为 feature/ bugfix/ hotfix/ chore/ docs/ refactor/ 前缀（见 AGENTS.md「分支与提交规范」）\n` +
        '  可用 git branch -m <新名> 改名',
    );
    process.exit(1);
  }
}
/* v8 ignore stop */
