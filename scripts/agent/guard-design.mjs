#!/usr/bin/env node
// PreToolUse 钩子：强制确认机制（现行规则，以此为准）。
// 协议：stdin 接收工具调用 JSON；exit 2 = 阻止（stderr 为原因）；exit 0 = 放行；
//   或 stdout 输出 hookSpecificOutput JSON（permissionDecision: "ask" 弹开发者确认）。
// 注意 fail-open：脚本自身异常时放行，避免钩子故障阻塞正常开发。
//
// 规则分工：
//   1. 项目所有文件修改默认放开；
//   2. 例外（需开发者确认）：scripts/、.husky/、.claude/、AGENTS.md、.gitignore、
//      工具链配置（.eslintrc*、eslint.config.*、tsconfig*.json）
//      ——Edit/Write 与 Bash 两个通道统一由本钩子
//      返回 ask 弹确认。不用 permissions.ask 承担的原因：acceptEdits 权限模式会
//      跳过权限系统的 ask，而钩子不受权限模式影响，任何模式下都会弹；
//      permissions.ask 中的同名条目保留作兜底（钩子故障/被禁用时生效）；
//   3. 产物区禁写（始终硬拦 exit 2）：packages/web-shared/tokens/dist/**
//      只由 pnpm build:tokens 生成，Edit/Write/Bash 写该区一律拦截
//      （会话外手动改由 design-watch 即时报告 + check:design 提交阻断兜底）；
//   4. Bash 通道的目标是正则猜的：可能误报（如 cp scripts/a /tmp/ 只是读出，
//      代价为多点一次确认），也有漏报（node -e 写文件、git apply 等不含
//      重定向/cp/mv 的写法识别不到）——漏报由 AGENTS.md 软规则与 pre-commit 兜底；
//   5. 安全兜底（始终硬拦 exit 2）：
//      R3 钩子绕过特征（--no-verify / core.hooksPath / 删改 .git/hooks / 跳过开关）——
//        绕过等于拆掉整个确认体系；
//      R4 rm -rf 指向根目录、家目录、项目根等高危删除。

// 产物区（只由 pnpm build:tokens 生成，禁写）
const DIST_FILE_RE = /^packages\/web-shared\/tokens\/dist\//;
const DIST_BASH_RE = /(^|[\s"'`(>])packages\/web-shared\/tokens\/dist\//;
const DIST_MSG =
  '[design-guard] 拦截：packages/web-shared/tokens/dist/ 是构建产物区，禁止修改。\n' +
  '  请修改 packages/design/tokens/tokens.json 后运行 pnpm build:tokens 重新生成。';

// 需开发者确认的文件（Edit/Write 通道，精确 file_path 匹配）
const CONFIRM_FILE_RE =
  /^(scripts\/|\.husky\/|\.claude\/|\.eslintrc|eslint\.config\.)|(^|\/)(AGENTS\.md|\.gitignore|tsconfig[^/]*\.json)$/;
const CONFIRM_FILE_REASON =
  '修改 scripts/、.husky/、.claude/、AGENTS.md、.gitignore 或工具链配置（ESLint / tsconfig），需开发者确认';

// 需开发者确认的路径（Bash 通道，正则猜目标）
const CONFIRM_BASH_RE = /(^|[\s"'`(>])((scripts|\.husky|\.claude)(\/|$)|AGENTS\.md\b|\.gitignore\b|\.eslintrc|eslint\.config\.|tsconfig[^\s/]*\.json)/;
const CONFIRM_BASH_REASON =
  '命令行写入 scripts/、.husky/、.claude/、AGENTS.md、.gitignore 或工具链配置（ESLint / tsconfig），需开发者确认';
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
const RM_RF_RE = /\brm\s+-(?:[a-zA-Z]*f[a-zA-Z]*r|[a-zA-Z]*r[a-zA-Z]*f)/;
const DANGER_TARGET_RE = /(\s|^)(--\s+)?(\/(?=\s|$)|~(?=\s|$|\/)|\$HOME(?=\s|$|\/)+|\.(?=\s|$)|\*(?=\s|$))/;

function deny(reason) {
  console.error(reason);
  process.exit(2);
}

function ask(reason) {
  console.log(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: 'ask',
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

function checkBash(input) {
  const command = input.command ?? '';

  // R3：钩子绕过特征（硬拦）
  for (const re of BYPASS_PATTERNS) {
    if (re.test(command)) {
      deny(`[design-guard] 拦截：命令含钩子绕过特征（${re.source}），提交检查不可跳过，请先通过 pnpm check:design`);
    }
  }

  // R4：高危删除（硬拦）
  if (RM_RF_RE.test(command) && DANGER_TARGET_RE.test(command)) {
    deny('[design-guard] 拦截：高危删除命令（rm -rf 指向根/家目录/项目根），如需执行请开发者手动操作');
  }

  // 规则 3：产物区禁写（硬拦）
  if (WRITE_OP_RE.test(command) && DIST_BASH_RE.test(command)) {
    deny(DIST_MSG);
  }

  // 规则 2（Bash 通道）：命令行写特殊路径 → 弹开发者确认
  if (WRITE_OP_RE.test(command) && CONFIRM_BASH_RE.test(command)) {
    ask(`[design-guard] ${CONFIRM_BASH_REASON}`);
  }
}

function checkFileEdit(input, cwd) {
  const rawPath = input.file_path ?? input.path ?? '';
  // 归一化为相对项目根的路径
  const rel = rawPath.startsWith(cwd) ? rawPath.slice(cwd.length).replace(/^\//, '') : rawPath;

  // 规则 3：产物区禁写（硬拦）
  if (DIST_FILE_RE.test(rel)) {
    deny(DIST_MSG);
  }

  // 规则 2（Edit/Write 通道）：特殊文件 → 弹开发者确认（不受 acceptEdits 模式影响）
  if (CONFIRM_FILE_RE.test(rel)) {
    ask(`[design-guard] ${CONFIRM_FILE_REASON}：${rel}`);
  }
}

function main(payload) {
  const toolName = payload.tool_name ?? payload.toolName ?? '';
  const input = payload.tool_input ?? payload.toolInput ?? {};
  const cwd = payload.cwd ?? process.cwd();

  if (toolName === 'Bash') {
    checkBash(input);
    return;
  }
  if (['Edit', 'Write', 'MultiEdit'].includes(toolName)) {
    checkFileEdit(input, cwd);
  }
}

// stdin 消费：数据是分批流进来的，'data' 逐批攒，'end'（宿主写完并关闭管道）才触发处理
let raw = '';
process.stdin.on('data', (chunk) => (raw += chunk));
process.stdin.on('end', () => {
  // 此刻 raw 才是完整的工具调用 JSON，此前解析可能只拿到半截
  try {
    main(JSON.parse(raw));
  } catch {
    // fail-open：JSON 解析失败等异常不阻塞开发
  }
  process.exit(0);
});
