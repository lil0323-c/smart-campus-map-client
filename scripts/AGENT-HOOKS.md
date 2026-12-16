# AGENT-HOOKS —— AI 钩子机制说明

本文档说明 `scripts/agent/` 下 AI 钩子的机制（当前在 `.claude/settings.json` 的 `hooks` 中注册）。面向**要修改/新增钩子规则**的开发者与 AI agent；行为规则本身在根 AGENTS.md，脚本索引在 `scripts/README.md`，这里只讲机制。

## 1. 两层架构：judge（裁判）+ adapter（执行官）

钩子按职责拆成两层，目录即分层：

```
scripts/agent/
├── judges/    # 裁判层：纯函数，(契约输入) → 结论。不碰 stdin/stdout、不懂任何工具的协议
│   └── *.judge.mjs（+ 同名 .test.mjs 行为单测）
├── claude/    # 执行官层：Claude Code 的协议适配，每钩子一个薄壳
│   └── *.mjs  # 读 stdin → 拍平为契约 → 调 judge → 翻译成 Claude 表态协议（exit 码 / hookSpecificOutput JSON）
└── path-util.mjs      # 共享：路径归一化
```

**契约原则**（跨工具复用的关键约定，写在每个 judge 的文件头注释里）：

1. **新增工具 = 新写 adapter，不动契约**：judge 的入参契约就是首个接入工具（Claude Code）payload 拍平后的形状；未来接入其他 agent 时，是它的 adapter 负责把自家 payload 映射到该契约，不反向抽象；
2. **契约只在必要时演化**：新工具有契约覆盖不了的信息时才加**可选字段**，只增不改。

拆分的收益：judge 是纯函数，单测不用起子进程；接新 agent 时只需写薄壳 adapter，判定逻辑零改动零回归。例外：design-watch 无条件全量检查、无判定分支，故不拆 judge 层（见「钩子总览」表）。

## 2. 四层防御全景

本仓的质量保障分四层。核心心智：**agent 工具钩子只是提效层（fail-fast），可被绕过是设计使然；不可绕过的闸门在工具无关的 git 钩子与仓库平台/CI。**

| 层 | 机制 | 时机 | 管什么 |
| --- | --- | --- | --- |
| 1 约定 | 根 AGENTS.md（跨 agent 工具通用） | AI/人阅读时 | 软约束：红线、流程、被拦后的动作 |
| 2 提效 | 钩子脚本 `scripts/agent/`（两层架构见上节，钩子清单见下节总览）+ `.claude/settings.json` permissions | AI 写文件/执行命令/会话开始/任务完成瞬间 | 文件修改默认放开；例外：闸门本体弹确认、硬拦（产物区禁写、钩子绕过与高危 rm -rf）、会话开始 design 漂移报告；TaskCompleted 仅做系统通知，不参与判定 |
| 3 提交 | husky（`.husky/`） | commit / push 时 | 本地闸门，工具无关（检查链见 [HUSKY-HOOKS.md](./HUSKY-HOOKS.md)） |
| 4 合入 | GitHub 分支保护 + CI | PR 合入时 | 终极闸门：main 禁直推、仅管理员可合并；CI（`.github/workflows/ci.yml`）重跑检查，堵住 `--no-verify` 等本地绕过 |

**被拦截时的标准动作：不换路径重试、不绕过（例如 Edit 被拦后改用 Bash 写文件），停下向开发者报告拦截原因并按指引处理。**

### Agent 工具接入

第 2 层通过 Claude Code 注册；未接入的其他工具不削弱底线（第 3、4 层兜底）：

- **Claude Code**：`.claude/settings.json` 配置 hooks 与 permissions.allow / ask / deny（清单均以该文件为唯一源，文档不复述）；其中 ask 的文件类条目与 pre-tool-guard 确认集、根 AGENTS.md 表述的三处一致性由 `check:confirm-set` 机器校验；
- **弹确认的只有闸门本体**：`.claude/settings*.json` 与 `.husky/`。Edit/Write 与命令行写这些路径由 pre-tool-guard 返回 ask（任意权限模式下生效；permissions.ask 同名条目兜底，仅非 acceptEdits 模式有效）。其余文件默认放开，由机器校验与提交前 diff 把关。

## 3. 钩子总览

| adapter（claude/） | judge（judges/） | 挂载点 | 职责 |
|---|---|---|---|
| `pre-tool-guard.mjs` | `pre-tool-guard.judge.mjs` | PreToolUse | 特殊文件修改弹确认；产物区 `tokens/dist` 禁写 + 安全硬拦 |
| `format-edit.mjs` | `format-edit.judge.mjs` | PostToolUse | 编辑后自动排版（`eslint --fix-type layout`，只排版） |
| `design-watch.mjs` | —（无条件全量检查，无判定逻辑） | SessionStart | 会话开始时的 design 漂移检测（发现会话外改动造成的不一致则报告） |
| `notify-task-completed.mjs` | `notify-task-completed.judge.mjs` | TaskCompleted | 任务完成时弹系统通知（node-notifier 跨平台；只通知，不参与判定） |

> 各 judge 的具体规则、触发范围以**文件头注释**为准（改规则时同步头注释，同一次提交）。

### 通知型钩子（TaskCompleted）与判定型钩子的协议差异

判定型钩子（PreToolUse 等）通过 stdout 的 `hookSpecificOutput` JSON 与宿主双向通信；通知型钩子**只做副作用、不做判定**，协议要求不同：

- **stdout 是自由文本**，宿主不解析 JSON，可打印诊断信息（adapter 打印解析出的 `subject`/`description`，便于确认取值来源）；
- **必须 exit 0**：TaskCompleted 钩子 exit 2 会阻止任务被标记完成，因此脚本全程兜底 try/catch，通知失败只写 stderr，绝不阻塞钩子流程；
- **stdin payload**：含 `task_subject` / `task_description` 等字段，不同任务来源（主会话任务 / 子 agent / 后台任务）结构可能不同，judge 的 `extractTaskInfo` 对 subject 与 description 分别多级取值；通知正文为「subject 已完成」+ 描述一行（描述缺失或与 subject 重复时省略）；
- **跨平台链路**：macOS 用 node-notifier 自带 terminal-notifier（v12 起为 universal 二进制，x86_64 + arm64 通吃），失败兜底 osascript（系统自带，零安装）；Windows 用 node-notifier 自带 SnoreToast；Linux 用系统 notify-send。依赖 `node-notifier` 为根 devDependency，`pnpm install` 自动获得。

## 4. 钩子协议（adapter 如何与 Claude Code 通信）

钩子是**子进程协议**，不是 API 调用。Claude Code 在工具执行前后 spawn 钩子命令，双方只通过三个通道通信——这些接线代码全部在 adapter 层：

一次钩子调用的完整时序：

1. **宿主 spawn 子进程**：执行什么命令、对哪些工具触发（matcher）、超时时间，全部由 `.claude/settings.json` 的 `hooks` 配置决定（本仓配置的是 `node <adapter>`，但协议与语言无关，任何能读写 stdin/stdout 的可执行命令都可以当钩子）；
2. **宿主 → adapter（stdin）**：写入本次工具调用的 JSON。数据是分批流进来的，adapter 用 `process.stdin.on('data')` 逐批攒、`process.stdin.on('end')`（宿主写完并关闭管道）才触发解析；
3. **adapter 拍平 payload 为契约形状，调用 judge 得结论**；
4. **adapter → 宿主（stdout）**：`console.log(JSON.stringify({...}))` 输出结构化决定，载体是 `hookSpecificOutput` 对象：`hookEventName` 声明事件名（如 `PreToolUse`），`permissionDecision` 三态——`allow` 放行 / `ask` 弹确认 / `deny` 拒绝，`permissionDecisionReason` 是给用户看的原因（完整写法见下方"要点"）；**无输出 = "没意见"**，交给权限系统走正常流程；
5. **adapter → 宿主（stderr）**：`console.error(...)` 输出反馈文本（拦截原因等，反馈给模型）；
6. **adapter → 宿主（退出码）**：`0` = 正常（有 JSON 按 JSON 执行），`2` = 拦截，其他 = 非阻断错误；**judge 永不退出**（它是纯函数），退出码策略由 adapter 独占；
7. **宿主按协议解析并执行动作**：弹确认框（ask）/ 拦截（deny 或 exit 2）/ 放行 / 把文本注入模型上下文。

要点：

- **stdout 的 JSON 就是"返回值"**。adapter 里没有"弹窗函数"，弹窗是宿主解析到 `permissionDecision: "ask"` 后自己做的；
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
- **stdout 必须干净**：判定型 adapter 正常路径（没意见）什么都不要打印，杂讯会干扰宿主解析（通知型 adapter 不受此限，见 §3 末尾小节）；
- **fail-open 约定**：adapter 自身异常时放行（exit 0/1），钩子故障不得阻塞正常开发。代价是故障期间约束失效，由 pre-commit 门禁兜底。

## 5. 权限模式与钩子的关系（关键认知）

**钩子不受权限模式影响，任何模式下都会执行；`permissions.ask` 则会被 `acceptEdits` 跳过。** 这是本仓把"特殊文件确认"放在钩子里、而不是只放 ask 规则的原因。

| 模式（shift+tab 切换） | permissions.ask 的 Edit/Write 确认 | 钩子返回的 ask | 钩子的 exit 2 硬拦 |
|---|---|---|---|
| default | 弹 | 弹 | 拦 |
| acceptEdits | **跳过**（自动批准） | **弹** | 拦 |
| plan | 不写文件 | —（不写文件） | — |
| bypassPermissions | 跳过 | 跳过 | 拦（推断，未实测；该模式已被下方设置禁用，日常不可达） |

配套设置：`.claude/settings.json` 已设 `"disableBypassPermissionsMode": "disable"`，堵死 bypassPermissions 这个绕过口。`permissions.ask` 中的文件条目保留作钩子故障时的兜底——但仅非 acceptEdits 模式生效（acceptEdits 会跳过 ask，此时钩子是唯一防线）。

## 6. 新增/修改规则的决策树

```
要约束一个行为？
├─ 需要在所有权限模式下都生效吗（acceptEdits 下也不能被跳过）？
│   ├─ 是 → 进钩子（钩子不受权限模式影响）
│   └─ 否 → permissions.ask 能表达吗（命令前缀 / 文件路径模式）？
│       ├─ 能   → 加进 settings.json 的 ask（简单、声明式）
│       └─ 不能 → 进钩子（如"按命令的目标文件判断"，ask 表达不了）
│
└─ 进钩子后再定强度：
    ├─ 用户可批准的事 → judge 返回 ask（adapter 翻译成弹确认）
    └─ 永远不该发生的事（绕过钩子、毁库操作）→ judge 返回 deny（adapter exit 2 硬拦）

落地后：规则改动落在 judges/*.judge.mjs（纯函数）+ 同名 .test.mjs；
新增/删除钩子时更新「钩子总览」表、settings.json 注册、scripts/README.md 索引；
根 AGENTS.md 相关描述如有涉及一并更新（以上均在同一个提交内完成）。
验证：改 judge 规则先改同名 .test.mjs，pnpm test:hooks 全绿后再过 pnpm check:confirm-set
（确认集三处一致性）；两者已在 pre-commit 按变更文件条件触发，无需手动记忆。
```

经验法则：**默认 permissions.ask；需要不受权限模式限制、或 ask 表达不了的，进钩子；判定逻辑永远写 judge，协议接线永远写 adapter。**
