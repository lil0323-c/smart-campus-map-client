#!/usr/bin/env node
// 一致性校验：pre-tool-guard 确认集 ↔ .claude/settings.json permissions.ask
// （Edit/Write 兜底条目）↔ AGENTS.md「需确认的文件」清单文本，三处漂移即报错。
// 防的是「钩子拦了但 ask 无兜底」「文档清单与机制不一致」这类枚举遗漏。
// 结构：比对逻辑为纯函数导出供单测；仓库读取主流程仅直接执行时激活
// 用法：pnpm check:confirm-set（pre-commit 在约束体系文件变更时自动执行）
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// 确认集的每个 glob 在 ask 中应有 Edit/Write 两条兜底
export function expectedAskRules(editWriteGlobs) {
  return editWriteGlobs.flatMap((g) => [`Edit(./${g})`, `Write(./${g})`]);
}

// 双向比对：ask 缺兜底条目 / ask 存在确认集之外的多余条目
export function diffAskRules(expected, askFileRules) {
  return [
    ...expected
      .filter((r) => !askFileRules.includes(r))
      .map((r) => `.claude/settings.json permissions.ask 缺少兜底条目：${r}`),
    ...askFileRules
      .filter((r) => !expected.includes(r))
      .map((r) => `.claude/settings.json permissions.ask 存在确认集之外的文件条目：${r}（多余或漂移）`),
  ];
}

// 文档清单比对：每个文档形态都应在 AGENTS.md 中以反引号形式出现
export function missingDocForms(docForms, agentsText) {
  return docForms
    .filter((d) => !agentsText.includes(`\`${d}\``))
    .map((d) => `AGENTS.md「需确认的文件」清单未提及：${d}`);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
// 主流程由子进程协议用例覆盖（spawnSync 进程边界外 V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
if (isMain) {
  const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

  const describe = JSON.parse(
    execFileSync('node', [join(root, 'scripts/agent/claude/pre-tool-guard.mjs'), '--describe'], {
      encoding: 'utf8',
    }),
  );
  const settings = JSON.parse(readFileSync(join(root, '.claude', 'settings.json'), 'utf8'));
  const agents = readFileSync(join(root, 'AGENTS.md'), 'utf8');

  const problems = [];

  // 反空转：describe 输出为空说明钩子侧抽取失效，比对会 vacuous 通过——宁可报错暴露
  const globs = describe.confirm?.editWriteGlobs ?? [];
  const docForms = describe.confirm?.docForms ?? [];
  if (!globs.length || !docForms.length) {
    problems.push(
      'pre-tool-guard --describe 输出为空（editWriteGlobs/docForms），一致性比对无法进行——describe 是否被改动？',
    );
  }

  const ask = settings.permissions?.ask ?? [];
  const expected = expectedAskRules(globs);
  const actualFileRules = ask.filter((r) => /^(?:Edit|Write)\(/.test(r));

  problems.push(...diffAskRules(expected, actualFileRules));
  problems.push(...missingDocForms(docForms, agents));

  if (problems.length) {
    console.error(`\n✗ check:confirm-set 未通过（${problems.length} 项）：\n`);
    for (const p of problems) console.error(`  ${p}`);
    console.error('\n确认集以 scripts/agent/judges/pre-tool-guard.judge.mjs 的 CONFIRM_PATHS 为准，三处须同一次变更同步。\n');
    process.exit(1);
  }
  console.log(`✓ check:confirm-set 通过（确认集 ${globs.length} 项，钩子 / ask / AGENTS.md 三处一致）`);
}
/* v8 ignore stop */
