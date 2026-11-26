# scripts/

仓库校验与守卫脚本，行为单测用 vitest。结构：`husky/` 放提交链路校验脚本（含被 pre-commit 调用的 check 系列），`agent/` 放 AI 约束层钩子（两层架构：`judges/` 纯判定 + `claude/` 协议适配，机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)），根目录平铺文档。

| 脚本 | 作用 | 触发时机 |
| --- | --- | --- |
| `husky/check-design.mjs` | tokens 产物与 design 源同步校验 + SPEC↔tokens 一致性 + 写死设计值扫描 | `pnpm check:design`；pre-commit / pre-push |
| `husky/check-branch-name.mjs` | 分支命名校验（`feature/` `bugfix/` 等前缀） | pre-commit / pre-push；post-checkout 提醒 |
| `husky/check-commit-msg.mjs` | 提交信息校验（Conventional Commits） | commit-msg |
| `husky/check-structure.mjs` | sites/ 子项目在根命令、design 扫描、README 中的登记检查；引用路径、集合一致性、文档↔现实一致性 | `pnpm check:structure`；pre-commit |
| `husky/check-confirm-set.mjs` | pre-tool-guard 确认集 ↔ settings.json ask 兜底 ↔ AGENTS.md 清单的三处一致性 | `pnpm check:confirm-set`；pre-commit（约束体系文件变更时） |
| `agent/claude/pre-tool-guard.mjs` + `agent/judges/pre-tool-guard.judge.mjs` | AI 工具调用的确认与拦截（特殊文件修改弹确认；产物区 `tokens/dist` 禁写、钩子绕过特征/高危命令硬拦，机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)）；adapter `--describe` 输出机器可读规则清单 | PreToolUse 钩子（配置见根 AGENTS.md） |
| `agent/claude/format-edit.mjs` + `agent/judges/format-edit.judge.mjs` | 编辑后自动排版（`eslint --fix-type layout`，职责单一） | PostToolUse 钩子 |
| `agent/claude/mark-edit.mjs` + `agent/judges/mark-edit.judge.mjs` | 编辑后按会话打「本回合有改动」标记（Stop 门禁触发信号，职责单一） | PostToolUse 钩子 |
| `agent/claude/design-watch.mjs` + `agent/judges/design-watch.judge.mjs` | design 文件修改后即时校验 SPEC↔tokens 一致性与产物同步（只报告不自动修复）；源码写入色值字面值时即时提醒；会话外漂移检查 | PostToolUse / SessionStart 钩子 |
| `agent/claude/check-after-edit.mjs` + `agent/judges/check-after-edit.judge.mjs` | 回合结束前的 lint / typecheck / check:design 门禁（有改动标记才执行） | Stop 钩子 |
| `agent/claude/notify-task-completed.mjs` + `agent/judges/notify-task-completed.judge.mjs` | 任务完成时弹系统通知（跨平台，基于 node-notifier；正文含 subject + 描述，多级取值兼容不同任务来源；只通知不参与判定，失败不阻塞钩子流程，机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)） | TaskCompleted 钩子 |
| `agent/session-flag.mjs` | 「本回合有改动」标记的路径约定（按 session_id 隔离），mark-edit 与 check-after-edit 共用 | 被两者的 claude adapter import |
| `agent/path-util.mjs` | 路径归一化（normalizeRel，cwd 边界比较）与扩展名判定（extOf），按项目内路径/文件类型判定的钩子共用 | 被 pre-tool-guard / design-watch / format-edit / mark-edit 的 judge import |
| `agent/judges/*.judge.test.mjs` | agent 钩子的行为单测（judge 判定函数进程内用例 + claude adapter 协议层子进程用例） | `pnpm test:hooks`；pre-commit（约束体系文件变更时） |
| `husky/*.test.mjs` | husky 校验脚本的行为单测（判定纯函数 + fixture 临时仓库 / 临时 git 仓库协议用例） | `pnpm test:hooks`；pre-commit（约束体系文件变更时） |

> `husky/design-consistency.mjs` 是 `check-design.mjs` 与 `agent/design-watch.mjs` 共用的校验逻辑（两处判定口径必须一致）。

## 约定

- 新增校验脚本命名 `check-<领域>.mjs`，提交链路（含 pre-commit 调用）放 `husky/`，AI 约束层放 `agent/`；文件头注释写明用途与触发方式，并在上表登记一行；
- 被 husky 或 AI 钩子调用的脚本属于约束体系，修改需经开发者确认（见根 AGENTS.md、[AGENT-HOOKS.md](./AGENT-HOOKS.md) 与 [HUSKY-HOOKS.md](./HUSKY-HOOKS.md)）；
- agent 钩子与 husky 校验脚本配同名 `.test.mjs` 行为单测（vitest 进程内跑判定函数 + 少量子进程协议用例），改脚本必须同步改测试；确认集等规则数据以钩子文件内常量为单一数据源，`husky/check-confirm-set.mjs` 负责比对 settings.json / AGENTS.md 不漂移；
- 机制文档按主题平级拆分：`README.md`（本索引）/ `AGENT-HOOKS.md`（AI 钩子机制）/ `HUSKY-HOOKS.md`（提交期闸门机制）；
- 目录/路径变更后，全仓（含 agent 配置文件）grep 旧路径，零残留才算完成；
- 依赖克制：新增 npm 包按根 AGENTS.md「依赖新增需先报告」确认后入根 devDependencies（现有两处：`agent/claude/notify-task-completed.mjs` 依赖 `node-notifier`——系统通知无 Node 内置能力，它只做通知不参与判定，故障不影响约束体系；`.test.mjs` 行为单测依赖 vitest——v4+ 要求 Node >= 20.12，与本仓 Node 22 锚定兼容）。
