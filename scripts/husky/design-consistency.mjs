// design 一致性校验共享逻辑：被 scripts/husky/check-design.mjs（硬门禁）
// 与 scripts/agent/design-watch.mjs（即时报告）共用，保证两处判定口径一致。
//
//   checkDistSync —— tokens 产物同步：build.mjs 重建到临时目录后与 dist 逐文件 diff
//   checkSpecTokensConsistency —— tokens.json 的色值必须已在 DESIGN-SPEC.md /
//     DESIGN-SPEC-APP.md（App 端差异文档，存在才读）中定义，
//     且主 SPEC「基础色板」章节（### 级，按标题名定位，不依赖章节编号）的色值必须
//     已落地 tokens.json（双向防绕过/防遗漏）；该章节被删/改名会报错而非静默跳过
//   findHardcodedColors + SCAN_DIRS/SCAN_EXTS —— 源码写死色值（hex / 颜色函数 /
//     CSS 颜色关键字）扫描，check-design 全量扫文件，design-watch 只扫单次写入的
//     内容，// design-allow 行豁免
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

// hex 色值统一口径（3/4/6/8 位）：tokens 收集、SPEC 定义集、写死色值扫描共用
// 同一模式源，避免各处对「什么是色值」判定不一
const HEX_SOURCE = String.raw`#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b`;
const HEX_RE = new RegExp(HEX_SOURCE, 'g');
// 反向（基础色板→tokens）只用 6 位：色板是规范 hex 表，值本就该全量 6 位；
// 放宽会对章节内可能出现的锚点链接（如 (#110-配色使用红线)）误报「未落地」
const HEX6_RE = /#[0-9a-fA-F]{6}\b/g;

// walk / checkDistSync 仅由 check-design 子进程链路覆盖（spawnSync 进程边界外 V8 不统计），忽略以免污染覆盖率报告
/* v8 ignore start */
function walk(dir, base = dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p, base));
    else out.push(relative(base, p));
  }
  return out;
}

// 返回 null = 同步；否则返回可读的不一致描述
export function checkDistSync(root) {
  const build = join(root, 'packages', 'design', 'tokens', 'build.mjs');
  const dist = join(root, 'packages', 'web-shared', 'tokens', 'dist');
  if (!existsSync(build)) return '未找到 packages/design/tokens/build.mjs，请确认目录结构完整';

  const tmp = mkdtempSync(join(tmpdir(), 'design-check-'));
  try {
    execFileSync(process.execPath, [
      build,
      '--web-out',
      join(tmp, 'web'),
      '--dart-out',
      join(tmp, 'app_tokens.dart'),
    ]);

    const expected = walk(join(tmp, 'web')).sort();
    const actual = walk(dist).sort();
    const missing = expected.filter((f) => !actual.includes(f));
    const extra = actual.filter((f) => !expected.includes(f));
    const changed = actual.filter(
      (f) =>
        expected.includes(f) &&
        readFileSync(join(dist, f), 'utf8') !== readFileSync(join(tmp, 'web', f), 'utf8'),
    );
    if (!missing.length && !extra.length && !changed.length) return null;
    return [
      ...missing.map((f) => `    缺失: ${f}`),
      ...extra.map((f) => `    多余: ${f}`),
      ...changed.map((f) => `    内容不一致: ${f}`),
    ].join('\n');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
/* v8 ignore stop */

function collectHexes(node, out = new Set()) {
  if (typeof node === 'string') {
    for (const m of node.matchAll(HEX_RE)) out.add(m[0].toUpperCase());
  } else if (node && typeof node === 'object') {
    for (const v of Object.values(node)) collectHexes(v, out);
  }
  return out;
}

// 返回 null = 一致；否则返回可读的不一致描述
export function checkSpecTokensConsistency(root) {
  const tokensPath = join(root, 'packages', 'design', 'tokens', 'tokens.json');
  const specPath = join(root, 'packages', 'design', 'docs', 'DESIGN-SPEC.md');
  const specAppPath = join(root, 'packages', 'design', 'docs', 'DESIGN-SPEC-APP.md');
  if (!existsSync(tokensPath) || !existsSync(specPath)) return null;

  const tokens = JSON.parse(readFileSync(tokensPath, 'utf8'));
  // APP 端差异文档同属规范出处（存在才拼入），其定义的色值同样合法
  const spec = (
    readFileSync(specPath, 'utf8') +
    (existsSync(specAppPath) ? '\n' + readFileSync(specAppPath, 'utf8') : '')
  ).toUpperCase();
  const tokenHexes = collectHexes(tokens.color ?? {});

  // SPEC 定义的色值全集，精确成员匹配而非子串包含
  // （子串语义会让 tokens 的 #FFFFFF 借 SPEC 里的 #FFFFFFFF 蒙混过关）
  const specHexes = new Set([...spec.matchAll(HEX_RE)].map((m) => m[0].toUpperCase()));

  // 正向：tokens.json 里每个色值都必须已在 SPEC 定义（不允许绕过 SPEC 定义颜色）
  const errors = [...tokenHexes]
    .filter((h) => !specHexes.has(h))
    .map(
      (h) =>
        `    tokens.json 的 ${h} 未在 DESIGN-SPEC.md / DESIGN-SPEC-APP.md 中定义` +
        '（禁止绕过 SPEC 定义颜色）',
    );

  // 反向：SPEC「基础色板」章节的色值必须已落地 tokens.json（改了 SPEC 不许漏改 tokens）。
  // 按章节标题定位（### 级、标题含「基础色板」），不依赖章节编号，编号调整不影响本检查；
  // 章节被删或改名则显式报错，杜绝静默跳过
  const paletteSection = spec
    .split(/^###\s+/m)
    .find((s) => (s.split('\n')[0] ?? '').includes('基础色板'));
  if (!paletteSection) {
    errors.push(
      '    未在 DESIGN-SPEC.md 找到「基础色板」章节（### 级标题），反向检查无法执行——章节标题是否被改动？',
    );
  } else {
    const paletteHexes = new Set(
      [...paletteSection.matchAll(HEX6_RE)].map((m) => m[0].toUpperCase()),
    );
    for (const h of paletteHexes) {
      if (!tokenHexes.has(h)) errors.push(`    SPEC 基础色板的 ${h} 未在 tokens.json 中落地`);
    }
  }

  return errors.length ? errors.join('\n') : null;
}

// ---------- 写死设计值扫描 ----------
// check-design 全量扫文件、design-watch 只扫单次写入内容，判定逻辑统一走这里
export const SCAN_DIRS = [
  'packages/web-shared/ui/src',
  'sites/web/src',
  'sites/admin/src',
];
// 新增样式文件类型时同步 agent/mark-edit.mjs 的 FLAG_EXTS（Stop 门禁触发范围）；
// check-structure.mjs（同目录）会机器校验 FLAG_EXTS ⊇ SCAN_EXTS，漏改会在 pre-commit 拦截。
// 色值模式（hex / 颜色函数 / 颜色关键字）语法无关，less/scss 等预处理器文件无需改判定逻辑
export const SCAN_EXTS = new Set(['.ts', '.tsx', '.css', '.less', '.scss', '.sass']);

// CSS 命名颜色（不含 transparent / currentColor——它们是合法的"无色/继承"用法）。
// 仅在颜色属性上下文中匹配（属性名 + : 或 =），避免误伤 token 属性访问
// （如 colors.palette.teal）、类名、普通文本
const CSS_COLOR_KEYWORDS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
  'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
  'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue',
  'darkcyan', 'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki',
  'darkmagenta', 'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon',
  'darkseagreen', 'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise',
  'darkviolet', 'deeppink', 'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick',
  'floralwhite', 'forestgreen', 'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod',
  'gray', 'green', 'greenyellow', 'grey', 'honeydew', 'hotpink', 'indianred', 'indigo',
  'ivory', 'khaki', 'lavender', 'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue',
  'lightcoral', 'lightcyan', 'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey',
  'lightpink', 'lightsalmon', 'lightseagreen', 'lightskyblue', 'lightslategray',
  'lightslategrey', 'lightsteelblue', 'lightyellow', 'lime', 'limegreen', 'linen',
  'magenta', 'maroon', 'mediumaquamarine', 'mediumblue', 'mediumorchid', 'mediumpurple',
  'mediumseagreen', 'mediumslateblue', 'mediumspringgreen', 'mediumturquoise',
  'mediumvioletred', 'midnightblue', 'mintcream', 'mistyrose', 'moccasin', 'navajowhite',
  'navy', 'oldlace', 'olive', 'olivedrab', 'orange', 'orangered', 'orchid', 'palegoldenrod',
  'palegreen', 'paleturquoise', 'palevioletred', 'papayawhip', 'peachpuff', 'peru', 'pink',
  'plum', 'powderblue', 'purple', 'rebeccapurple', 'red', 'rosybrown', 'royalblue',
  'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell', 'sienna', 'silver',
  'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen', 'steelblue',
  'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
];
const KEYWORD_ALT = CSS_COLOR_KEYWORDS.join('|');
// 直接颜色属性（CSS 连写、camelCase、JSX 属性、JS 对象键如 Leaflet 的 color/fillColor）
const NAMED_COLOR_DIRECT_RE = new RegExp(
  String.raw`(?:^|[^\w-])(?:color|backgroundColor|background-color|background|borderColor|border-color|outlineColor|outline-color|textDecorationColor|text-decoration-color|caretColor|caret-color|fillColor|fill|stroke)\s*[:=]\s*['"]?\s*(?:${KEYWORD_ALT})\b`,
  'i',
);
// 复合简写属性：属性后同声明值内任意位置出现颜色名
// （如 border: 1px solid red、background: linear-gradient(red, blue)、boxShadow: '0 0 4px gold'）。
// 已知取舍：JS 中 border 等键后若紧跟含英文颜色词的普通字符串会误报，用 design-allow 豁免
const NAMED_COLOR_SHORTHAND_RE = new RegExp(
  String.raw`(?:^|[^\w-])(?:background|border|outline|boxShadow|box-shadow|text-decoration)\s*:[^;}]*\b(?:${KEYWORD_ALT})\b`,
  'i',
);

const HARDCODED_PATTERNS = [
  { re: new RegExp(HEX_SOURCE), label: 'hex 色值' },
  // CSS 大小写不敏感：RGB()/HSL() 等大写写法同样算写死色值
  { re: /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/i, label: '颜色函数' },
  { re: NAMED_COLOR_DIRECT_RE, label: 'CSS 颜色关键字' },
  { re: NAMED_COLOR_SHORTHAND_RE, label: 'CSS 颜色关键字' },
];

// 返回 [{ line, label, text }]；含 design-allow 的行豁免
export function findHardcodedColors(lines) {
  const out = [];
  lines.forEach((line, i) => {
    if (line.includes('design-allow')) return;
    for (const { re, label } of HARDCODED_PATTERNS) {
      if (re.test(line)) {
        out.push({ line: i + 1, label, text: line.trim().slice(0, 80) });
        break;
      }
    }
  });
  return out;
}
