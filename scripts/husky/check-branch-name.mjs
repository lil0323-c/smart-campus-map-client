#!/usr/bin/env node
// 分支命名校验（AGENTS.md「分支与提交规范」）：master/main 或 feature/ bugfix/ hotfix/ chore/ docs/ refactor/ 前缀
// 被 .husky/pre-commit 与 .husky/pre-push 共用
import { execFileSync } from 'node:child_process';

const branch = execFileSync('git', ['symbolic-ref', '--short', 'HEAD'], {
  encoding: 'utf8',
}).trim();

const VALID = /^(master|main|(feature|bugfix|hotfix|chore|docs|refactor)\/.+)$/;

if (!VALID.test(branch)) {
  console.error(
    `✗ 分支名 '${branch}' 不符合规范：应为 feature/ bugfix/ hotfix/ chore/ docs/ refactor/ 前缀（见 AGENTS.md「分支与提交规范」）\n` +
      '  可用 git branch -m <新名> 改名',
  );
  process.exit(1);
}
