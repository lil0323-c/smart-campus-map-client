#!/usr/bin/env node
// 提交信息校验（AGENTS.md「分支与提交规范」Conventional Commits 约定）
// 被 .husky/commit-msg 调用，$1 = 提交信息文件路径
import { readFileSync } from 'node:fs';

const msg = readFileSync(process.argv[2], 'utf8').split('\n')[0].trim();

// merge / revert 等 git 自动生成的提交信息直接放行
if (/^(Merge|Revert|fixup!|squash!)/.test(msg)) process.exit(0);

const VALID = /^(feat|fix|chore|docs|refactor|test|build|ci)(\(.+\))?:\s*\S+/;

if (!VALID.test(msg)) {
  console.error(
    `✗ 提交信息不符合 Conventional Commits：'${msg}'\n` +
      '  格式：<type>: <描述>，type 取 feat / fix / chore / docs / refactor / test / build / ci\n' +
      '  示例：feat: 地图页增加关键词搜索',
  );
  process.exit(1);
}
