#!/usr/bin/env node
// 结构一致性检查：sites/ 下每个子项目是否在各散点完成登记
//   1. 根 package.json 有 dev:<name> / build:<name> / preview:<name> 命令
//   2. 全量 build 覆盖该包（pnpm -r 拓扑执行，或 --filter 显式包含）
//   3. scripts/husky/design-consistency.mjs 的 SCAN_DIRS 包含 sites/<name>/src
//   4. README.md「项目组成」包含该模块行
// 连线检查：.claude/settings.json 的 hooks、.husky/ 钩子、package.json scripts、
//   permissions.ask 中引用的脚本路径与目录前缀必须存在（glob 模式跳过）；
//   抽取结果为空视为解析失效（反空转：检查器不得什么都看不到还亮绿灯）
// 集合一致性：agent/judges/mark-edit.judge.mjs 的 FLAG_EXTS（Stop 门禁触发范围）必须覆盖
//   husky/design-consistency.mjs 的 SCAN_EXTS（写死色值扫描范围）与根 lint 命令的
//   --ext 列表（lint 覆盖的代码类型），漏了会出现「该类文件改动整体跳过回合门禁」的空洞；
//   根 lint --ext、lint-staged glob 还必须与 agent/judges/format-edit.judge.mjs 的 ESLINT_EXTS
//   相等（「哪些类型要 eslint 排版」三处同源，漂移会让 layout 问题拖到门禁才暴露）；
//   SCAN_DIRS 中每个扫描目录必须真实存在（包迁移/改名后指向消失目录会让色值扫描静默漏区）
// 文档↔现实一致性（人工登记的文档，曾真实漂移过）：
//   .claude/settings.json hooks 注册的每个 agent 钩子必须出现在 AGENT-HOOKS.md 总览表；
//   scripts/ 下每个非 .test.mjs 的 .mjs 必须出现在 scripts/README.md 索引
//   （.test.mjs 测试文件不登记，否则索引被测试文件刷屏）；
//   .husky/ 每个钩子文件与 scripts/husky/ 每个校验脚本必须出现在 HUSKY-HOOKS.md
// 结构：解析与比对为纯函数导出供单测；仓库扫描主流程仅直接执行时激活
// 用法：pnpm check:structure（pre-commit 钩子自动执行）
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ESLINT_EXTS } from '../agent/judges/format-edit.judge.mjs';
import { FLAG_EXTS } from '../agent/judges/mark-edit.judge.mjs';
import { SCAN_DIRS, SCAN_EXTS } from './design-consistency.mjs';

const STAGED_GLOB_RE = /^\*\.(?:\{([^}]+)\}|(\w+))$/;

// lint-staged 的 key 形如 *.{ts,tsx} 或 *.ts → 扩展名集合；无法解析返回 null
export function parseStagedGlob(pattern) {
  const m = STAGED_GLOB_RE.exec(pattern);
  if (!m) return null;
  return new Set((m[1] ?? m[2]).split(',').map((e) => `.${e}`));
}

// 从 lint 命令（如 eslint . --ext .ts,.tsx）解析 --ext 扩展名列表
export function parseLintExts(cmd) {
  return (/--ext\s+(\S+)/.exec(cmd ?? '')?.[1] ?? '').split(',').filter(Boolean);
}

// 集合差异：actual 相对 base 缺了哪些、多了哪些
export function diffExts(base, actual) {
  return {
    missing: [...base].filter((e) => !actual.has(e)),
    extra: [...actual].filter((e) => !base.has(e)),
  };
}

// 「哪些类型要 eslint 排版」三处同源：format-edit.judge.mjs 的 ESLINT_EXTS 是唯一基准，
// 根 lint --ext 与 lint-staged glob 必须与之相等（不等 → 排版自动化打折扣，
// layout 问题拖到 lint 门禁才暴露）
// 仅被下方 isMain 主流程调用（子进程覆盖，V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
function assertSameExts(problems, label, actualSet) {
  const { missing, extra } = diffExts(ESLINT_EXTS, actualSet);
  if (missing.length || extra.length) {
    problems.push(
      `package.json ${label} 与 agent/judges/format-edit.judge.mjs 的 ESLINT_EXTS 不一致` +
        `（缺少: ${missing.join(' ') || '无'}；多出: ${extra.join(' ') || '无'}）`,
    );
  }
}
/* v8 ignore stop */

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
// 主流程由子进程协议用例覆盖（spawnSync 进程边界外 V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
if (isMain) {
  const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
  const SITES = join(root, 'sites');

  const sites = readdirSync(SITES, { withFileTypes: true })
    .filter((d) => d.isDirectory() && existsSync(join(SITES, d.name, 'package.json')))
    .map((d) => ({
      dir: d.name,
      pkg: JSON.parse(readFileSync(join(SITES, d.name, 'package.json'), 'utf8')).name,
    }));

  const rootPkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const scripts = rootPkg.scripts ?? {};
  const designConsistency = readFileSync(join(root, 'scripts', 'husky', 'design-consistency.mjs'), 'utf8');
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const buildAll = scripts.build ?? '';

  const problems = [];
  for (const { dir, pkg } of sites) {
    for (const kind of ['dev', 'build', 'preview']) {
      if (!scripts[`${kind}:${dir}`]) {
        problems.push(`sites/${dir}：根 package.json 缺少 ${kind}:${dir} 命令`);
      }
    }
    if (!/\s-r(\s|$)/.test(buildAll) && pkg && !buildAll.includes(pkg)) {
      problems.push(`sites/${dir}：全量 build 未覆盖（建议改为 pnpm -r build 按拓扑序自动编队）`);
    }
    if (!designConsistency.includes(`sites/${dir}/src`)) {
      problems.push(`sites/${dir}：scripts/husky/design-consistency.mjs 的 SCAN_DIRS 未包含 sites/${dir}/src`);
    }
    if (!readme.includes(`sites/${dir}/`)) {
      problems.push(`sites/${dir}：README.md「项目组成」缺少该模块行`);
    }
  }

  // SCAN_DIRS 中的每个扫描目录必须存在：包迁移/改名后指向消失目录会让色值扫描静默漏区
  for (const d of SCAN_DIRS) {
    if (!existsSync(join(root, d))) {
      problems.push(`design-consistency.mjs 的 SCAN_DIRS 指向不存在的目录：${d}（色值扫描会静默漏掉该区）`);
    }
  }

  // 连线检查：配置引用的脚本路径与权限规则的目录前缀必须存在
  const wiring = [];
  const claudeCfg = JSON.parse(readFileSync(join(root, '.claude', 'settings.json'), 'utf8'));

  for (const group of Object.values(claudeCfg.hooks ?? {})) {
    for (const h of group ?? []) {
      for (const hk of h.hooks ?? []) {
        const m = /^node (scripts\/\S+)/.exec(hk.command ?? '');
        if (m) wiring.push(['.claude/settings.json hooks', m[1]]);
      }
    }
  }

  for (const f of readdirSync(join(root, '.husky'), { withFileTypes: true })) {
    if (!f.isFile()) continue;
    const content = readFileSync(join(root, '.husky', f.name), 'utf8');
    for (const m of content.matchAll(/scripts\/[\w./-]+\.mjs/g)) {
      wiring.push([`.husky/${f}`, m[0]]);
    }
  }

  for (const [name, cmd] of Object.entries(scripts)) {
    for (const m of String(cmd).matchAll(/scripts\/[\w./-]+\.mjs/g)) {
      wiring.push([`package.json ${name}`, m[0]]);
    }
  }

  for (const rule of claudeCfg.permissions?.ask ?? []) {
    const m = /^(?:Edit|Write)\(\.\/([\w*.-]+(?:\/[\w*.-]+)*)\/\**/.exec(rule);
    if (m && !m[1].includes('*')) wiring.push(['.claude/settings.json permissions', m[1]]);
  }

  // 反空转：三类来源一条都没抽到，说明解析规则与目标格式已脱节，
  // 继续比对只会 vacuous 通过——宁可报错暴露
  if (!wiring.length) {
    problems.push('连线抽取结果为空（settings hooks / .husky / package.json scripts 均未匹配）——解析规则疑似失效，检查器在空转');
  }

  for (const [from, p] of wiring) {
    if (!existsSync(join(root, p))) {
      problems.push(`${from} 引用了不存在的路径：${p}`);
    }
  }

  // 文档↔现实一致性①：settings.json hooks 注册的每个 agent 钩子在 AGENT-HOOKS.md 总览表有行
  const agentHooksDoc = readFileSync(join(root, 'scripts', 'AGENT-HOOKS.md'), 'utf8');
  const agentHookFiles = new Set();
  for (const group of Object.values(claudeCfg.hooks ?? {})) {
    for (const h of group ?? []) {
      for (const hk of h.hooks ?? []) {
        const m = /^node (scripts\/agent\/[\w./-]+\.mjs)/.exec(hk.command ?? '');
        if (m) agentHookFiles.add(basename(m[1]));
      }
    }
  }
  for (const f of agentHookFiles) {
    if (!agentHooksDoc.includes(`\`${f}\``)) {
      problems.push(`scripts/AGENT-HOOKS.md「钩子总览」未登记 ${f}（.claude/settings.json 已注册该钩子）`);
    }
  }

  // 文档↔现实一致性②：scripts/ 每个非 .test.mjs 的 .mjs 在 scripts/README.md 索引有行
  const scriptsReadme = readFileSync(join(root, 'scripts', 'README.md'), 'utf8');
  const scriptFiles = ['', 'agent', 'agent/claude', 'agent/judges', 'husky'].flatMap((sub) =>
    readdirSync(join(root, 'scripts', sub), { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.endsWith('.mjs') && !d.name.endsWith('.test.mjs'))
      .map((d) => join(sub, d.name)),
  );
  for (const f of scriptFiles) {
    if (!scriptsReadme.includes(basename(f))) {
      problems.push(`scripts/README.md 索引未登记 ${f}（.test.mjs 测试文件不登记）`);
    }
  }

  // 文档↔现实一致性③：HUSKY-HOOKS.md 登记提交链路——
  // .husky/ 每个钩子文件在「git 钩子总览」有行；scripts/husky/ 每个校验脚本在「校验脚本」表有行
  const huskyHooksDoc = readFileSync(join(root, 'scripts', 'HUSKY-HOOKS.md'), 'utf8');
  for (const f of readdirSync(join(root, '.husky'), { withFileTypes: true })) {
    if (!f.isFile()) continue; // 跳过 husky 运行时目录 _（不随仓库分发）
    if (!huskyHooksDoc.includes(`\`${f.name}\``)) {
      problems.push(`scripts/HUSKY-HOOKS.md「git 钩子总览」未登记 .husky/${f.name}`);
    }
  }
  const huskyScripts = readdirSync(join(root, 'scripts', 'husky'), { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.mjs') && !d.name.endsWith('.test.mjs'))
    .map((d) => d.name);
  for (const f of huskyScripts) {
    if (!huskyHooksDoc.includes(`\`${f}\``)) {
      problems.push(`scripts/HUSKY-HOOKS.md「校验脚本」表未登记 ${f}`);
    }
  }

  // 集合一致性：Stop 门禁触发范围必须覆盖写死色值扫描范围（两个集合分别定义在
  // mark-edit.mjs 与 design-consistency.mjs，新增样式文件类型时须同步两边）
  for (const ext of SCAN_EXTS) {
    if (!FLAG_EXTS.has(ext)) {
      problems.push(
        `agent/judges/mark-edit.judge.mjs 的 FLAG_EXTS 缺少 ${ext}` +
          '（design-consistency.mjs 的 SCAN_EXTS 已覆盖，该类文件的改动会跳过回合门禁）',
      );
    }
  }

  // 同型校验：根 lint 命令 --ext 覆盖的代码类型也必须在 FLAG_EXTS 内
  // （调整 lint 覆盖时 mark-edit 漏改，该类文件的改动会跳过回合门禁）
  const lintExts = parseLintExts(scripts.lint);
  for (const ext of lintExts) {
    if (!FLAG_EXTS.has(ext)) {
      problems.push(
        `agent/judges/mark-edit.judge.mjs 的 FLAG_EXTS 缺少 ${ext}` +
          '（package.json lint --ext 已覆盖，该类文件的改动会跳过回合门禁）',
      );
    }
  }

  assertSameExts(problems, 'lint --ext', new Set(lintExts));

  const stagedExts = new Set();
  for (const pattern of Object.keys(rootPkg['lint-staged'] ?? {})) {
    const exts = parseStagedGlob(pattern);
    if (!exts) {
      problems.push(`package.json lint-staged 的模式 '${pattern}' 无法解析为扩展名集合（预期形如 *.{ts,tsx} 或 *.ts）`);
      continue;
    }
    for (const e of exts) stagedExts.add(e);
  }
  assertSameExts(problems, 'lint-staged glob', stagedExts);

  if (problems.length) {
    console.error(`\n✗ check:structure 未通过（${problems.length} 项）：\n`);
    for (const p of problems) console.error(`  ${p}`);
    console.error('\n请按上述各项完成同步（sites 登记 / 引用路径 / 集合一致性）。\n');
    process.exit(1);
  }
  console.log(`✓ check:structure 通过（sites/ 下 ${sites.length} 个子项目均已登记）`);
}
/* v8 ignore stop */
