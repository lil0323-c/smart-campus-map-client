#!/usr/bin/env node
// 结构一致性检查：sites/ 下每个子项目是否在各散点完成登记
//   1. 根 package.json 有 dev:<name> / build:<name> / preview:<name> 命令
//   2. 全量 build 覆盖该包（pnpm -r 拓扑执行，或 --filter 显式包含）
//   3. scripts/husky/design-consistency.mjs 的 SCAN_DIRS 包含 sites/<name>/src
//   4. README.md「项目组成」包含该模块行
// 连线检查：.claude/settings.json 的 hooks、.husky/ 钩子、package.json scripts、
//   permissions.ask 中引用的脚本路径与目录前缀必须存在（glob 模式跳过）
// 用法：pnpm check:structure（可选：接入 pre-commit 钩子）
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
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

for (const [from, p] of wiring) {
  if (!existsSync(join(root, p))) {
    problems.push(`${from} 引用了不存在的路径：${p}`);
  }
}

if (problems.length) {
  console.error(`\n✗ check:structure 未通过（${problems.length} 项）：\n`);
  for (const p of problems) console.error(`  ${p}`);
  console.error('\n新增 sites 子项目时，请同步完成上述登记。\n');
  process.exit(1);
}
console.log(`✓ check:structure 通过（sites/ 下 ${sites.length} 个子项目均已登记）`);
