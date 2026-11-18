# AGENT-HOOKS —— AI 钩子机制说明

本文档说明 `scripts/agent/` 下 Claude Code 钩子的机制（在 `.claude/settings.json` 的 `hooks` 中注册）。面向**要修改/新增钩子规则**的开发者与 AI agent；行为规则本身在根 AGENTS.md，脚本索引在 `scripts/README.md`，这里只讲机制。

## 1. 钩子总览

| 脚本 | 挂载点 | 职责 |
|---|---|---|
| `pre-tool-guard.mjs` | PreToolUse | 特殊文件修改弹确认；产物区 `tokens/dist` 禁写 + 安全硬拦 |
| `format-edit.mjs` | PostToolUse | 编辑后自动排版（`eslint --fix-type layout`，只排版） |
| `mark-edit.mjs` | PostToolUse | 编辑后按会话打「本回合有改动」标记（Stop 门禁触发信号） |
| `design-watch.mjs` | PostToolUse / SessionStart | design 一致性即时校验与漂移报告、写死色值即时提醒 |
| `check-after-edit.mjs` | Stop | 回合结束验证门禁（已拦过一轮仍失败时降级警告，防死循环） |
| `notify-task-completed.mjs` | TaskCompleted | 任务完成时弹系统通知（node-notifier 跨平台；只通知，不参与判定） |

> 各脚本的具体规则、触发范围、输出语义以**文件头注释**为准（改规则时同步头注释，同一次提交）。

### 通知型钩子（TaskCompleted）与判定型钩子的协议差异

判定型钩子（PreToolUse 等）通过 stdout 的 `hookSpecificOutput` JSON 与宿主双向通信；通知型钩子**只做副作用、不做判定**，协议要求不同：

- **stdout 是自由文本**，宿主不解析 JSON，可打印诊断信息（本脚本打印解析出的 `subject`，便于确认取值来源）；
- **必须 exit 0**：TaskCompleted 钩子 exit 2 会阻止任务被标记完成，因此脚本全程兜底 try/catch，通知失败只写 stderr，绝不阻塞钩子流程；
- **stdin payload**：含 `task_subject` / `task_description` 等字段，不同任务来源（主会话任务 / 子 agent / 后台任务）结构可能不同，`extractTaskInfo` 对 subject 与 description 分别多级取值；通知正文为「subject 已完成」+ 描述一行（描述缺失或与 subject 重复时省略）；
- **跨平台链路**：macOS 优先 brew 原生 terminal-notifier（node-notifier 自带二进制为 Intel 版，无 Rosetta 的 M 系机器不可跑），失败兜底 osascript（系统自带，零安装）；Windows 用 node-notifier 自带 SnoreToast；Linux 用系统 notify-send。依赖 `node-notifier` 为根 devDependency，`pnpm install` 自动获得。

## 2. 钩子协议（钩子如何与 Claude Code 通信）

钩子是**子进程协议**，不是 API 调用。Claude Code 在工具执行前后 spawn 钩子命令，双方只通过三个通道通信：

一次钩子调用的完整时序：

1. **宿主 spawn 子进程**：执行什么命令、对哪些工具触发（matcher）、超时时间，全部由 `.claude/settings.json` 的 `hooks` 配置决定（本仓配置的是 `node <script>`，但协议与语言无关，任何能读写 stdin/stdout 的可执行命令都可以当钩子）；
2. **宿主 → 脚本（stdin）**：写入本次工具调用的 JSON。数据是分批流进来的，脚本用 `process.stdin.on('data')` 逐批攒、`process.stdin.on('end')`（宿主写完并关闭管道）才触发解析（注释样板见 `pre-tool-guard.mjs` 尾部）；
3. **脚本执行判断逻辑**；
4. **脚本 → 宿主（stdout）**：`console.log(JSON.stringify({...}))` 输出结构化决定，载体是 `hookSpecificOutput` 对象：`hookEventName` 声明事件名（如 `PreToolUse`），`permissionDecision` 三态——`allow` 放行 / `ask` 弹确认 / `deny` 拒绝，`permissionDecisionReason` 是给用户看的原因（完整写法见下方"要点"）；**无输出 = "没意见"**，交给权限系统走正常流程；
5. **脚本 → 宿主（stderr）**：`console.error(...)` 输出反馈文本（拦截原因等，反馈给模型）；
6. **脚本 → 宿主（退出码）**：`process.exit(code)`，`0` = 正常（有 JSON 按 JSON 执行），`2` = 拦截，其他 = 非阻断错误；
7. **宿主按协议解析并执行动作**：弹确认框（ask）/ 拦截（deny 或 exit 2）/ 放行 / 把文本注入模型上下文。

要点：

- **stdout 的 JSON 就是"返回值"**。脚本里没有"弹窗函数"，弹窗是宿主解析到 `permissionDecision: "ask"` 后自己做的；
- **ask 弹窗的标准写法**（PreToolUse）：

  ```js
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'PreToolUse',
      permissionDecision: 'ask',            // allow / ask / deny
      permissionDecisionReason: '给用户看的原因',
    },
  }));
  process.exit(0);
  ```

  宿主收到 ask 后**挂起工具调用并弹确认框**：用户批准才执行，拒绝/取消则工具调用被拒绝（模型收到"用户拒绝"反馈）。默认不放行；
- **stdout 必须干净**：正常路径（没意见）什么都不要打印，杂讯会干扰宿主解析；
- **fail-open 约定**：脚本自身异常时放行（exit 0/1），钩子故障不得阻塞正常开发。代价是故障期间约束失效，由 pre-commit 门禁兜底。

## 3. 权限模式与钩子的关系（关键认知）

**钩子不受权限模式影响，任何模式下都会执行；`permissions.ask` 则会被 `acceptEdits` 跳过。** 这是本仓把"特殊文件确认"放在钩子里、而不是只放 ask 规则的原因。

| 模式（shift+tab 切换） | permissions.ask 的 Edit/Write 确认 | 钩子返回的 ask | 钩子的 exit 2 硬拦 |
|---|---|---|---|
| default | 弹 | 弹 | 拦 |
| acceptEdits | **跳过**（自动批准） | **弹** | 拦 |
| plan | 不写文件 | —（不写文件） | — |
| bypassPermissions | 跳过 | 跳过 | 拦（推断，未实测；该模式已被下方设置禁用，日常不可达） |

配套设置：`.claude/settings.json` 已设 `"disableBypassPermissionsMode": "disable"`，堵死 bypassPermissions 这个绕过口。`permissions.ask` 中的文件条目保留作钩子故障时的兜底——但仅非 acceptEdits 模式生效（acceptEdits 会跳过 ask，此时钩子是唯一防线）。

## 4. 新增/修改规则的决策树

```
要约束一个行为？
├─ 需要在所有权限模式下都生效吗（acceptEdits 下也不能被跳过）？
│   ├─ 是 → 进钩子（钩子不受权限模式影响）
│   └─ 否 → permissions.ask 能表达吗（命令前缀 / 文件路径模式）？
│       ├─ 能   → 加进 settings.json 的 ask（简单、声明式）
│       └─ 不能 → 进钩子（如"按命令的目标文件判断"，ask 表达不了）
│
└─ 进钩子后再定强度：
    ├─ 用户可批准的事 → 返回 ask JSON（弹确认）
    └─ 永远不该发生的事（绕过钩子、毁库操作）→ exit 2 硬拦

落地后：新增/删除脚本时更新「钩子总览」表；规则细节变化同步对应脚本的文件头注释；
根 AGENTS.md 相关描述如有涉及一并更新（以上均在同一个提交内完成）。
验证：改 pre-tool-guard 规则先改同名 .test.mjs，pnpm test:hooks 全绿后再过 pnpm check:confirm-set
（确认集三处一致性）；两者已在 pre-commit 按变更文件条件触发，无需手动记忆。
```

经验法则：**默认 permissions.ask；需要不受权限模式限制、或 ask 表达不了的，进钩子。**
