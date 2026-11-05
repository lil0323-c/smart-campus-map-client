#!/usr/bin/env node
// design 约束校验（AGENTS.md「design 约束」的机器执行层）：
//   1. tokens 产物同步检查 —— packages/web-shared/tokens/dist 必须与 packages/design 源一致
//      （重建到临时目录后 diff，逻辑见 ./design-consistency.mjs，与 design-watch.mjs 共用）
//   2. SPEC ↔ tokens 一致性 —— 色值不允许绕过 DESIGN-SPEC.md / DESIGN-SPEC-APP.md
//      定义，改了 SPEC 不许漏改 tokens
//   3. 写死设计值扫描 —— 源码禁止 hex / 颜色函数 / CSS 颜色关键字等写死色值
//     （行尾 // design-allow 豁免）
//
// 用法：pnpm check:design（pre-commit 钩子自动执行）
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkDistSync, checkSpecTokensConsistency, findHardcodedColors, SCAN_DIRS, SCAN_EXTS } from './design-consistency.mjs';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const errors = [];

function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(relative(base, p));
  }
  return out;
}

// ---------- 1. tokens 产物同步检查 ----------
const distErr = checkDistSync(root);
if (distErr?.startsWith('未找到')) {
  console.error('\n✗ check:design 未通过：\n');
  console.error(`[design 检查] ${distErr}\n`);
  process.exit(1);
}
if (distErr) {
  errors.push(
    '[tokens 同步检查] packages/web-shared/tokens/dist 与 packages/design 源不同步，请运行 pnpm build:tokens：\n' +
      distErr,
  );
}

// ---------- 2. SPEC ↔ tokens 一致性检查 ----------
const specErr = checkSpecTokensConsistency(root);
if (specErr) {
  errors.push(
    '[SPEC 一致性] tokens.json 与 DESIGN-SPEC.md / DESIGN-SPEC-APP.md 不一致' +
      '（规范数值须先改 SPEC 再同步 tokens，见 packages/design/AGENTS.md）：\n' +
      specErr,
  );
}

// ---------- 3. 写死设计值扫描 ----------
const violations = [];
for (const dir of SCAN_DIRS) {
  let files;
  try {
    files = walk(join(root, dir)).map((f) => join(dir, f));
  } catch {
    continue;
  }
  for (const file of files) {
    if (!SCAN_EXTS.has(file.slice(file.lastIndexOf('.')))) continue;
    const lines = readFileSync(join(root, file), 'utf8').split('\n');
    for (const v of findHardcodedColors(lines)) {
      violations.push(`    ${file}:${v.line}  ${v.label}  ${v.text}`);
    }
  }
}
if (violations.length) {
  errors.push(
    '[写死设计值] 以下位置出现颜色字面值，请改用 design token（--campus-* 变量或 TS 常量）；' +
      '确属特例时在行尾加 // design-allow 豁免：\n' +
      violations.join('\n'),
  );
}

// ---------- 汇总 ----------
if (errors.length) {
  console.error(`\n✗ check:design 未通过（${errors.length} 项）：\n`);
  for (const e of errors) console.error(e + '\n');
  process.exit(1);
}
console.log('✓ check:design 通过（tokens 产物同步 / SPEC 一致 / 无写死设计值）');
