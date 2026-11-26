#!/usr/bin/env node
// design-consistency.mjs 的行为单测：checkSpecTokensConsistency 用临时 fixture 根目录
// 验证正/反向口径（hex 位数 / 精确匹配 / SPEC-APP 拼接），findHardcodedColors 验证
// 色值模式。checkDistSync（全量重建 diff）由 pnpm check:design 真实覆盖，不在此重复。
// 运行：pnpm test:hooks（pre-commit 在约束体系文件变更时自动执行）
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';

import { checkSpecTokensConsistency, findHardcodedColors } from './design-consistency.mjs';

const roots = [];
afterAll(() => roots.forEach((r) => rmSync(r, { recursive: true, force: true })));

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
  expect(checkSpecTokensConsistency(root)).toBe(null);
});

test('正向：tokens 色值未在 SPEC 定义 → 报错', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', rogue: '#123456' } },
    spec: specWith(),
  });
  const err = checkSpecTokensConsistency(root);
  expect(err).toMatch(/#123456 未在 DESIGN-SPEC\.md \/ DESIGN-SPEC-APP\.md 中定义/);
});

test('正向：3 位与 8 位 hex 同样纳入检查（D1：不再静默跳过非 6 位色值）', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', short: '#ABC', alpha: '#A1B2C3DD' } },
    spec: specWith(),
  });
  const err = checkSpecTokensConsistency(root);
  expect(err).toMatch(/#ABC 未在/);
  expect(err).toMatch(/#A1B2C3DD 未在/);
});

test('正向：SPEC 已定义的 3 位 / 8 位 hex → 通过', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', short: '#ABC', alpha: '#A1B2C3DD' } },
    spec: specWith('补充说明：#ABC 与 #A1B2C3DD 为合法变体。'),
  });
  expect(checkSpecTokensConsistency(root)).toBe(null);
});

test('正向：精确匹配而非子串（D2：SPEC 只有 #FFFFFFFF 时 tokens 的 #FFFFFF 不算已定义）', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3', white: '#FFFFFF' } },
    spec: specWith('阴影示意：#FFFFFFFF。'),
  });
  const err = checkSpecTokensConsistency(root);
  expect(err).toMatch(/#FFFFFF 未在/);
});

test('正向：SPEC 含锚点链接（如 #110-配色使用红线）不干扰判定', () => {
  const root = makeRoot({
    tokens: { color: { primary: '#A1B2C3' } },
    // 锚点写进基础色板章节内：反向只用 6 位 hex，#110 不会被当成待落地色值
    spec: specWith('[1.10 配色使用红线](#110-配色使用红线)'),
  });
  expect(checkSpecTokensConsistency(root)).toBe(null);
});

// ---------- checkSpecTokensConsistency：SPEC-APP 拼接（D4） ----------

test('D4：仅 DESIGN-SPEC-APP.md 定义的色值 → 通过；无 APP 文档 → 报错', () => {
  const tokens = { color: { primary: '#A1B2C3', appOnly: '#C0FFEE' } };
  const withApp = makeRoot({ tokens, spec: specWith(), specApp: '# App 端差异\n\n#C0FFEE 启动页\n' });
  expect(checkSpecTokensConsistency(withApp)).toBe(null);

  const withoutApp = makeRoot({ tokens, spec: specWith() });
  expect(checkSpecTokensConsistency(withoutApp)).toMatch(/#C0FFEE 未在/);
});

// ---------- checkSpecTokensConsistency：反向（基础色板须落地 tokens） ----------

test('反向：基础色板色值未落地 tokens.json → 报错', () => {
  const root = makeRoot({
    tokens: { color: {} },
    spec: specWith(),
  });
  expect(checkSpecTokensConsistency(root)).toMatch(/#A1B2C3 未在 tokens\.json 中落地/);
});

test('反向：「基础色板」章节缺失 → 显式报错而非静默跳过', () => {
  const root = makeRoot({
    tokens: { color: {} },
    spec: '# 设计规范\n\n### 1.1 色板（改名了）\n\n#A1B2C3\n',
  });
  expect(checkSpecTokensConsistency(root)).toMatch(/未在 DESIGN-SPEC\.md 找到「基础色板」章节/);
});

test('兜底：tokens 无 color 键按空集处理（不跳过反向检查），color 成员为 null 跳过不误报', () => {
  // tokens.color ?? {}：空 tokens 触发反向「色板未落地」报错而非崩溃
  const noColor = makeRoot({ tokens: {}, spec: specWith() });
  expect(checkSpecTokensConsistency(noColor)).toMatch(/SPEC 基础色板的 #A1B2C3 未在 tokens\.json 中落地/);

  // collectHexes 遇 null 成员跳过，其余色值正常参与双向检查
  const nullMember = makeRoot({ tokens: { color: { primary: '#A1B2C3', empty: null } }, spec: specWith() });
  expect(checkSpecTokensConsistency(nullMember)).toBe(null);
});

test('缺 tokens.json 或主 SPEC 时静默跳过（结构未就绪不算不一致）', () => {
  const root = mkdtempSync(join(tmpdir(), 'design-consistency-test-'));
  roots.push(root);
  expect(checkSpecTokensConsistency(root)).toBe(null);
});

// ---------- findHardcodedColors：色值模式 ----------

test('写死色值：3/4/6/8 位 hex 均命中', () => {
  for (const hex of ['#FFF', '#FFFF', '#FFFFFF', '#FFFFFFFF']) {
    const hits = findHardcodedColors([`.a { color: ${hex}; }`]);
    expect(hits.length, hex).toBe(1);
    expect(hits[0].label).toBe('hex 色值');
  }
});

test('写死色值：颜色函数大小写不敏感（D5：RGB()/HSL() 同样命中）', () => {
  for (const fn of ['rgb(1,2,3)', 'RGB(1,2,3)', 'HSL(0,0%,0%)', 'Oklch(50% 0.1 20)']) {
    const hits = findHardcodedColors([`.a { color: ${fn}; }`]);
    expect(hits.length, fn).toBe(1);
    expect(hits[0].label).toBe('颜色函数');
  }
});

test('写死色值：design-allow 行豁免，非颜色词不误报', () => {
  expect(findHardcodedColors(['.a { color: #fff; } // design-allow']).length).toBe(0);
  expect(findHardcodedColors(['const x = "#110-配色使用红线"']).length, '字符串里的 hex 形态仍算写死（豁免走 design-allow）').toBe(1);
  expect(findHardcodedColors(['border: 1px solid var(--campus-border);']).length).toBe(0);
});
