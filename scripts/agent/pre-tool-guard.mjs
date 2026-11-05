#!/usr/bin/env node
// PreToolUse 钩子：特殊文件修改弹确认；产物区 tokens/dist 禁写；钩子绕过特征与高危 rm -rf 硬拦。
// 协议（Claude Code 钩子约定）：宿主执行本脚本时经 stdin 传入本次工具调用 JSON
//   （tool_name / tool_input / cwd，样例见测试文件）。退出码：2 = 拦截（stderr 反馈给模型）；
//   1 = 脚本自身异常（Node 默认退出，非阻断；fail-open——勿为「规范」改成 exit 2，否则一次
//   脚本 bug 会锁死全会话工具调用）；0 = 无强制意见——stdout 空则交权限系统正常流程，
//   有输出则必须是 hookSpecificOutput JSON（本钩子只产出 permissionDecision: "ask"）。
//
// 结构：规则数据（CONFIRM_PATHS 等常量）→ 纯函数 evaluate(payload) 返回决定
//   → 进程协议适配层（stdin / exit / --describe）。单测见同名 .test.mjs（pnpm test:hooks）；
//   --describe 输出机器可读的规则清单，供 scripts/husky/check-confirm-set.mjs 做三处一致性比对。
//
// 规则分工：
//   1. 项目所有文件修改默认放开；
//   2. 例外（需开发者确认）：scripts/**/*.mjs（不含 .test.mjs）、.husky/、AGENTS.md、
//      .claude/settings*.json
//      ——即「AI 自身的约束规则与执法层」。Edit/Write 与 Bash 两个通道统一由本钩子
//      返回 ask 弹确认。不用 permissions.ask 承担的原因：acceptEdits 权限模式会
//      跳过权限系统的 ask，而钩子不受权限模式影响，任何模式下都会弹；
//      permissions.ask 中的同名条目保留作兜底（钩子故障/被禁用、且处于非
//      acceptEdits 模式时才生效）；
//   3. 产物区禁写（始终硬拦 exit 2）：packages/web-shared/tokens/dist/**
//      只由 pnpm build:tokens 生成，Edit/Write/Bash 写该区一律拦截
//      （会话外手动改由 design-watch 即时报告 + check:design 提交阻断兜底）；
//   4. Bash 通道的目标是正则猜的：可能误报（如 cp scripts/a /tmp/ 只是读出，
//      代价为多点一次确认），也有漏报（node -e 写文件、git apply、绝对项目路径等
//      识别不到的写法）——漏报由 AGENTS.md 软规则与 pre-commit 兜底；
//   5. 安全兜底（始终硬拦 exit 2）：
//      R3 钩子绕过特征（--no-verify / core.hooksPath / 删改 .git/hooks / 跳过开关）——
//        绕过等于拆掉整个确认体系；
//      R4 rm -rf 指向根目录、家目录、项目根等高危删除。

import { pathToFileURL } from 'node:url';

import { normalizeRel } from './path-util.mjs';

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
//   fileRe  —— 本钩子 Edit/Write 通道的匹配（file_path 精确判定）
//   bashRe  —— 本钩子 Bash 通道的匹配（命令文本猜目标）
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

// 纯函数：工具调用 payload → 决定（allow / ask / deny），不读写 stdin/stdout，供单测直接调用
export function evaluate(payload) {
  const toolName = payload.tool_name ?? payload.toolName ?? '';
  const input = payload.tool_input ?? payload.toolInput ?? {};
  const cwd = payload.cwd ?? process.cwd();

  if (toolName === 'Bash') return evaluateBash(input);
  if (['Edit', 'Write', 'MultiEdit'].includes(toolName)) return evaluateFileEdit(input, cwd);
  return { action: 'allow' };
}

// 机器可读的规则清单，供 scripts/husky/check-confirm-set.mjs 与 settings.json / AGENTS.md 做一致性比对
const DESCRIBE = {
  confirm: {
    editWriteGlobs: CONFIRM_PATHS.map((p) => p.glob),
    docForms: CONFIRM_PATHS.map((p) => p.doc),
  },
};

// 进程协议适配层：stdin/stdout/exit 的接线代码，不含判定逻辑。
// 仅直接执行（node pre-tool-guard.mjs）时激活；被 .test.mjs import 时跳过，
// 否则测试进程会挂在 stdin 监听上。经符号链接执行时 argv[1] 与 import.meta.url
// 不等会导致本层不激活（静默全放行），钩子注册须用直接路径。
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  if (process.argv.includes('--describe')) {
    console.log(JSON.stringify(DESCRIBE));
  } else {
    let raw = '';
    // stdin 消费：数据是分批流进来的，'data' 逐批攒，'end'（Claude Code 主程序写完并关闭管道）才触发处理
    process.stdin.on('data', (chunk) => (raw += chunk));
    process.stdin.on('end', () => {
      // 此刻 raw 才是完整的工具调用 JSON，此前解析可能只拿到半截。
      // 用 process.exitCode 而非 process.exit()：管道输出是异步的，exit() 会丢弃
      // 缓冲区里未 flush 的数据——ask JSON 被截断会被宿主当成「无意见」静默放行；
      // 赋值后事件循环自然排空退出，输出保证写完
      try {
        const decision = evaluate(JSON.parse(raw));
        if (decision.action === 'deny') {
          console.error(decision.reason);
          process.exitCode = 2;
          return;
        }
        if (decision.action === 'ask') {
          console.log(
            JSON.stringify({
              hookSpecificOutput: {
                hookEventName: 'PreToolUse',
                permissionDecision: 'ask',
                permissionDecisionReason: decision.reason,
              },
            }),
          );
        }
      } catch {
        // fail-open：JSON 解析失败等异常不阻塞开发
      }
    });
  }
}
