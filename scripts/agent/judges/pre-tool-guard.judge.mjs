#!/usr/bin/env node
// pre-tool-guard 裁判层：工具调用 → 决定（allow / ask / deny），纯函数，零副作用。
//
// 【契约】入参为首个接入工具（Claude Code）payload 拍平后的形状：
//   evaluate({ tool, input, cwd })
//     tool  —— 归一化工具名：'Bash' | 'Edit' | 'Write' | 'MultiEdit'
//               （新工具的 adapter 负责把自家工具名映射到该集合）
//     input —— 文件类工具取 input.file_path ?? input.path；Bash 取 input.command
//     cwd   —— 项目根目录（用于绝对路径归一）
//   返回 { action: 'allow' | 'ask' | 'deny', reason? }
//
// 契约演化原则（全仓 judges 通用）：
//   1. 新增工具 = 新写 adapter，不动本契约——adapter 负责把自家 payload 映射进来；
//   2. 契约只在必要时演化：新工具有契约覆盖不了的信息时才加可选字段，只增不改。
//
// 规则分工：
//   1. 项目所有文件修改默认放开；
//   2. 例外（ask）：scripts/**/*.mjs（不含 .test.mjs）、.husky/、AGENTS.md、
//      .claude/settings*.json ——即「AI 自身的约束规则与执法层」；
//   3. 产物区禁写（deny）：packages/web-shared/tokens/dist/** 只由 pnpm build:tokens 生成；
//   4. Bash 通道的目标是正则猜的：可能误报（如 cp scripts/a /tmp/ 只是读出），
//      也有漏报（node -e 写文件、git apply 等）——漏报由 AGENTS.md 软规则与 pre-commit 兜底；
//   5. 安全兜底（deny）：R3 钩子绕过特征（--no-verify / core.hooksPath / 删改 .git/hooks /
//      跳过开关）；R4 rm -rf 指向根目录、家目录、项目根等高危删除。
import { normalizeRel } from '../path-util.mjs';

// 产物区（只由 pnpm build:tokens 生成，禁写）
// (?:\.\/)?：覆盖 ./packages/... 写法（/ 不在边界类里，/tmp 等项目外路径不会误命中）
const DIST_FILE_RE = /^packages\/web-shared\/tokens\/dist\//;
const DIST_BASH_RE = /(^|[\s"'`(>])(?:\.\/)?packages\/web-shared\/tokens\/dist\//;
const DIST_MSG =
  '[guard] 拦截：packages/web-shared/tokens/dist/ 是构建产物区，禁止修改。\n' +
  '  请修改 packages/design/tokens/tokens.json 后运行 pnpm build:tokens 重新生成。';

// 需开发者确认的路径集。四个字段各服务一处：
//   glob    —— 对应 .claude/settings.json permissions.ask 的 Edit/Write(./<glob>) 兜底条目
//   doc     —— AGENTS.md「需确认的文件」清单中的展示形式
//   fileRe  —— Edit/Write 通道的匹配（file_path 精确判定）
//   bashRe  —— Bash 通道的匹配（命令文本猜目标）
// 四处（含本文件）任何一处单独改动都会被 scripts/husky/check-confirm-set.mjs 拦下。
const CONFIRM_PATHS = [
  {
    glob: 'scripts/**/*.mjs',
    doc: 'scripts/**/*.mjs（不含 .test.mjs）',
    // (?<!\.test)：.test.mjs 是验证产物而非执法逻辑，放开不弹确认
    // （settings.json 的 ask 兜底因 glob 无法表达排除仍覆盖它，属可接受的从严）
    fileRe: /^scripts\/.+(?<!\.test)\.mjs$/,
    bashRe: /scripts\/[^\s"']*(?<!\.test)\.mjs/,
  },
  {
    glob: '.husky/**',
    doc: '.husky/',
    fileRe: /^\.husky\//,
    bashRe: /\.husky(\/|$)/,
  },
  {
    glob: '**/AGENTS.md',
    doc: 'AGENTS.md',
    fileRe: /(^|\/)AGENTS\.md$/,
    bashRe: /AGENTS\.md\b(?![.\w])/,
  },
  {
    glob: '.claude/settings*.json',
    doc: '.claude/settings*.json',
    fileRe: /^\.claude\/settings[^/]*\.json$/,
    // (?![.\w]) 收尾：避免命中 settings.json.bak 等衍生文件（与 fileRe 的 $ 锚定同口径）
    bashRe: /\.claude\/settings[^\s/]*\.json(?![.\w])/,
  },
];
const CONFIRM_FILE_RE = new RegExp(CONFIRM_PATHS.map((p) => `(?:${p.fileRe.source})`).join('|'));
// 并集必须整体包进 (?:...)：否则 | 会让边界前缀只对第一个分支生效，其余分支退化为全串匹配；
// (?:\.\/)? 覆盖 ./scripts/... 写法（/ 不在边界类里，/tmp 等项目外路径不会误命中）
const CONFIRM_BASH_RE = new RegExp(
  // 模板串里须写 \\. 才能得到正则的 \.（直接写 \. 会被模板转义吞掉，退化成任意字符）
  `${/(^|[\s"'`(>])/.source}(?:\\./)?(?:${CONFIRM_PATHS.map((p) => p.bashRe.source).join('|')})`,
);
const CONFIRM_FILE_REASON =
  '修改 scripts/ 下的 .mjs 脚本（不含 .test.mjs）、.husky/、AGENTS.md 或 .claude/settings 配置（AI 自身规则与执法层），需开发者确认';
const CONFIRM_BASH_REASON =
  '命令行写入 scripts/ 下的 .mjs 脚本（不含 .test.mjs）、.husky/、AGENTS.md 或 .claude/settings 配置（AI 自身规则与执法层），需开发者确认';
// 已知边界：2>/dev/null 等无害重定向也会命中，属规则4已声明的误报容忍范围
const WRITE_OP_RE = />(?!&)|\btee\b|\bsed\s+-i|\bcp\b|\bmv\b|\brm\b|\btruncate\b/;

// R3：钩子绕过特征
const BYPASS_PATTERNS = [
  /--no-verify/,
  /core\.hooksPath/i,
  /\.git\/hooks/,
  /SKIP_SIMPLE_GIT_HOOKS/,
  /HUSKY\s*=\s*0/,
];

// R4：rm -rf 指向危险目标（精确匹配 /、~、$HOME、.、*，不误伤 rm -rf ./dist 等正常清理）
// 已知边界：flags 拆开写（rm -r -f）识别不到，与规则4其他漏报一样由 AGENTS.md 软规则兜底
const RM_RF_RE = /\brm\s+-(?:[a-zA-Z]*f[a-zA-Z]*r|[a-zA-Z]*r[a-zA-Z]*f)/;
const DANGER_TARGET_RE = /(\s|^)(--\s+)?(\/(?=\s|$)|~(?=\s|$|\/)|\$HOME(?=\s|$|\/)|\.(?=\s|$)|\*(?=\s|$))/;

function evaluateBash(input) {
  const command = input.command ?? '';

  // R3：钩子绕过特征（硬拦）
  for (const re of BYPASS_PATTERNS) {
    if (re.test(command)) {
      return {
        action: 'deny',
        reason: `[guard] 拦截：命令含钩子绕过特征（${re.source}），提交检查不可跳过，请先通过 pnpm check:design`,
      };
    }
  }

  // R4：高危删除（硬拦）
  if (RM_RF_RE.test(command) && DANGER_TARGET_RE.test(command)) {
    return {
      action: 'deny',
      reason: '[guard] 拦截：高危删除命令（rm -rf 指向根/家目录/项目根），如需执行请开发者手动操作',
    };
  }

  // 规则 3：产物区禁写（硬拦）
  if (WRITE_OP_RE.test(command) && DIST_BASH_RE.test(command)) {
    return { action: 'deny', reason: DIST_MSG };
  }

  // 规则 2（Bash 通道）：命令行写特殊路径 → 弹开发者确认
  if (WRITE_OP_RE.test(command) && CONFIRM_BASH_RE.test(command)) {
    return { action: 'ask', reason: `[guard] ${CONFIRM_BASH_REASON}` };
  }

  return { action: 'allow' };
}

function evaluateFileEdit(input, cwd) {
  const rawPath = input.file_path ?? input.path ?? '';
  const rel = normalizeRel(rawPath, cwd);

  // 规则 3：产物区禁写（硬拦）
  if (DIST_FILE_RE.test(rel)) {
    return { action: 'deny', reason: DIST_MSG };
  }

  // 规则 2（Edit/Write 通道）：特殊文件 → 弹开发者确认（不受 acceptEdits 模式影响）
  if (CONFIRM_FILE_RE.test(rel)) {
    return { action: 'ask', reason: `[guard] ${CONFIRM_FILE_REASON}：${rel}` };
  }

  return { action: 'allow' };
}

// 纯函数：归一化后的工具调用 → 决定（allow / ask / deny），不读写 stdin/stdout，供单测直接调用
export function evaluate({ tool, input, cwd }) {
  if (tool === 'Bash') return evaluateBash(input ?? {});
  if (['Edit', 'Write', 'MultiEdit'].includes(tool)) return evaluateFileEdit(input ?? {}, cwd);
  return { action: 'allow' };
}

// 机器可读的规则清单，供 scripts/husky/check-confirm-set.mjs 与 settings.json / AGENTS.md 做一致性比对
export const DESCRIBE = {
  confirm: {
    editWriteGlobs: CONFIRM_PATHS.map((p) => p.glob),
    docForms: CONFIRM_PATHS.map((p) => p.doc),
  },
};
