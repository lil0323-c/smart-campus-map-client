#!/usr/bin/env node
// design-consistency.mjs 的行为单测：checkSpecTokensConsistency 用临时 fixture 根目录
// 验证正/反向口径（hex 位数 / 精确匹配 / SPEC-APP 拼接），findHardcodedColors 验证
// 色值模式。checkDistSync（全量重建 diff）由 pnpm check:design 真实覆盖，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll as after, test } from 'vitest';
import assert from 'node:assert/strict';

import { checkSpecTokensConsistency, findHardcodedColors } from './design-consistency.mjs';

const roots = [];
after(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

// 搭一个最小 fixture 仓库：只含本检查依赖的 tokens.json 与 SPEC 文档
function makeRoot({ tokens, spec, specApp }) {
  const root = mkdtempSync(join(tmpdir(), 'design-consistency-test-'));
  roots.push(root);
  mkdirSync(join(root, 'packages/design/tokens'), { recursive: true });
  mkdirSync(join(root, 'packages/design/docs'), { recursive: true });
  writeFileSync(join(root, 'packages/design/tokens/tokens.json'), JSON.stringify(tokens));
  writeFileSync(join(root, 'packages/design/docs/DESIGN-SPEC.md'), spec);
  if (specApp !== undefined) {
    writeFileSync(join(root, 'packages/design/docs/DESIGN-SPEC-APP.md'), specApp);
  }
  return root;
}

const PALETTE = '### 1.1 基础色板（全站唯一写死 hex 处）\n\n| 色值 |\n| #A1B2C3 |\n';
const specWith = (extra = '') => `# 设计规范\n\n${PALETTE}\n${extra}`;

// ---------- checkSpecTokensConsistency：正向（tokens 色值须在 SPEC 有定义） ----------

test('正向：tokens 色值均在 SPEC 定义（大小写不敏感）→ 通过', () => {
  const root = makeRoot({ tokens: { color: { primary: '#a1b2c3' } }, spec: specWith() });
  assert.equal(checkSpecTokensConsistency(root), null);
});

test('正向：tokens 色值未在 SPEC 定义 → 报错', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', rogue: '#123456' } },
    spec: specWith(),
  });
  const err = checkSpecTokensConsistency(root);
  assert.match(err, /#123456 未在 DESIGN-SPEC\.md \/ DESIGN-SPEC-APP\.md 中定义/);
});

test('正向：3 位与 8 位 hex 同样纳入检查（D1：不再静默跳过非 6 位色值）', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', short: '#ABC', alpha: '#A1B2C3DD' } },
    spec: specWith(),
  });
  const err = checkSpecTokensConsistency(root);
  assert.match(err, /#ABC 未在/);
  assert.match(err, /#A1B2C3DD 未在/);
});

test('正向：SPEC 已定义的 3 位 / 8 位 hex → 通过', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', short: '#ABC', alpha: '#A1B2C3DD' } },
    spec: specWith('补充说明：#ABC 与 #A1B2C3DD 为合法变体。'),
  });
  assert.equal(checkSpecTokensConsistency(root), null);
});

test('正向：精确匹配而非子串（D2：SPEC 只有 #FFFFFFFF 时 tokens 的 #FFFFFF 不算已定义）', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', white: '#FFFFFF' } },
    spec: specWith('阴影示意：#FFFFFFFF。'),
  });
  const err = checkSpecTokensConsistency(root);
  assert.match(err, /#FFFFFF 未在/);
});

test('正向：SPEC 含锚点链接（如 #110-配色使用红线）不干扰判定', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3' } },
    // 锚点写进基础色板章节内：反向只用 6 位 hex，#110 不会被当成待落地色值
    spec: specWith('[1.10 配色使用红线](#110-配色使用红线)'),
  });
  assert.equal(checkSpecTokensConsistency(root), null);
});

// ---------- checkSpecTokensConsistency：SPEC-APP 拼接（D4） ----------

test('D4：仅 DESIGN-SPEC-APP.md 定义的色值 → 通过；无 APP 文档 → 报错', () => {
  const tokens = { color: { primary: '#A1B2C3', appOnly: '#C0FFEE' } };
  const withApp = makeRoot({ tokens, spec: specWith(), specApp: '# App 端差异\n\n#C0FFEE 启动页\n' });
  assert.equal(checkSpecTokensConsistency(withApp), null);

  const withoutApp = makeRoot({ tokens, spec: specWith() });
  assert.match(checkSpecTokensConsistency(withoutApp), /#C0FFEE 未在/);
});

// ---------- checkSpecTokensConsistency：反向（基础色板须落地 tokens） ----------

test('反向：基础色板色值未落地 tokens.json → 报错', () => {
  const root = makeRoot({
    tokens: { color: {} },
    spec: specWith(),
  });
  assert.match(checkSpecTokensConsistency(root), /#A1B2C3 未在 tokens\.json 中落地/);
});

test('反向：「基础色板」章节缺失 → 显式报错而非静默跳过', () => {
  const root = makeRoot({
    tokens: { color: {} },
    spec: '# 设计规范\n\n### 1.1 色板（改名了）\n\n#A1B2C3\n',
  });
  assert.match(checkSpecTokensConsistency(root), /未在 DESIGN-SPEC\.md 找到「基础色板」章节/);
});

test('缺 tokens.json 或主 SPEC 时静默跳过（结构未就绪不算不一致）', () => {
  const root = mkdtempSync(join(tmpdir(), 'design-consistency-test-'));
  roots.push(root);
  assert.equal(checkSpecTokensConsistency(root), null);
});

// ---------- findHardcodedColors：色值模式 ----------

test('写死色值：3/4/6/8 位 hex 均命中', () => {
  for (const hex of ['#FFF', '#FFFF', '#FFFFFF', '#FFFFFFFF']) {
    const hits = findHardcodedColors([`.a { color: ${hex}; }`]);
    assert.equal(hits.length, 1, hex);
    assert.equal(hits[0].label, 'hex 色值');
  }
});

test('写死色值：颜色函数大小写不敏感（D5：RGB()/HSL() 同样命中）', () => {
  for (const fn of ['rgb(1,2,3)', 'RGB(1,2,3)', 'HSL(0,0%,0%)', 'Oklch(50% 0.1 20)']) {
    const hits = findHardcodedColors([`.a { color: ${fn}; }`]);
    assert.equal(hits.length, 1, fn);
    assert.equal(hits[0].label, '颜色函数');
  }
});

test('写死色值：design-allow 行豁免，非颜色词不误报', () => {
  assert.equal(findHardcodedColors(['.a { color: #fff; } // design-allow']).length, 0);
  assert.equal(findHardcodedColors(['const x = "#110-配色使用红线"']).length, 1, '字符串里的 hex 形态仍算写死（豁免走 design-allow）');
  assert.equal(findHardcodedColors(['border: 1px solid var(--campus-border);']).length, 0);
});
