#!/usr/bin/env node
// 提交信息校验（AGENTS.md「分支与提交规范」Conventional Commits 约定）
// 被 .husky/commit-msg 调用，$1 = 提交信息文件路径
// 结构：判定正则导出供单测；主流程仅直接执行时激活
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// merge / revert / 交互式 rebase 等 git 自动生成的提交信息直接放行
export const AUTO_MSG_RE = /^(Merge|Revert|fixup!|squash!)/;

// Conventional Commits：<type>: <描述>，冒号后恰好一个空格（与 AGENTS.md 示例一致）；
// scope 可选，如 feat(map): xxx
export const COMMIT_MSG_RE = /^(feat|fix|chore|docs|refactor|test|build|ci)(\(.+\))?: \S/;

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
// 主流程由子进程协议用例覆盖（spawnSync 进程边界外 V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
if (isMain) {
  const msg = readFileSync(process.argv[2], 'utf8').split('\n')[0].trim();

  if (!AUTO_MSG_RE.test(msg) && !COMMIT_MSG_RE.test(msg)) {
    console.error(
      `✗ 提交信息不符合 Conventional Commits：'${msg}'\n` +
        '  格式：<type>: <描述>（冒号后一个空格），type 取 feat / fix / chore / docs / refactor / test / build / ci\n' +
        '  示例：feat: 地图页增加关键词搜索',
    );
    process.exit(1);
  }
}
/* v8 ignore stop */
