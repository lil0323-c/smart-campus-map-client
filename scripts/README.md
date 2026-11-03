# scripts/

仓库校验与守卫脚本，零依赖（纯 Node）。结构：`husky/` 放 git 钩子校验脚本，`agent/` 放 AI 约束层钩子，根目录平铺手动命令。

| 脚本 | 作用 | 触发时机 |
| --- | --- | --- |
| `husky/check-design.mjs` | tokens 产物与 design 源同步校验 + SPEC↔tokens 一致性 + 写死设计值扫描 | `pnpm check:design`；pre-commit / pre-push |
| `husky/check-branch-name.mjs` | 分支命名校验（`feature/` `bugfix/` 等前缀） | pre-commit / pre-push；post-checkout 提醒 |
| `husky/check-commit-msg.mjs` | 提交信息校验（Conventional Commits） | commit-msg |
| `check-structure.mjs` | sites/ 子项目在根命令、design 扫描、README 中的登记检查 | `pnpm check:structure` |
| `agent/guard-design.mjs` | AI 工具调用的确认与拦截（特殊文件修改弹确认；产物区 `tokens/dist` 禁写、钩子绕过特征/高危命令硬拦，机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)） | PreToolUse 钩子（配置见根 AGENTS.md） |
| `agent/format-edit.mjs` | 编辑后自动排版（`eslint --fix-type layout`）+ 打改动标记 | PostToolUse 钩子 |
| `agent/design-watch.mjs` | design 文件修改后即时校验 SPEC↔tokens 一致性与产物同步（只报告不自动修复）；源码写入色值字面值时即时提醒；会话外漂移检查 | PostToolUse / SessionStart 钩子 |
| `agent/check-after-edit.mjs` | 回合结束前的 lint / typecheck / check:design 门禁（有改动标记才执行） | Stop 钩子 |

> `husky/design-consistency.mjs` 是 `check-design.mjs` 与 `agent/design-watch.mjs` 共用的校验逻辑（两处判定口径必须一致）。

## 约定

- 新增校验脚本命名 `check-<领域>.mjs`，husky 调用的放 `husky/`，AI 约束层放 `agent/`，纯手动命令平铺；文件头注释写明用途与触发方式，并在上表登记一行；
- 被 husky 或 AI 钩子调用的脚本属于约束体系，修改需经开发者确认（见根 AGENTS.md、[AGENT-HOOKS.md](./AGENT-HOOKS.md) 与 [HUSKY-HOOKS.md](./HUSKY-HOOKS.md)）；
- 机制文档按主题平级拆分：`README.md`（本索引）/ `AGENT-HOOKS.md`（AI 钩子机制）/ `HUSKY-HOOKS.md`（提交期闸门机制）；
- 目录/路径变更后，全仓（含 agent 配置文件）grep 旧路径，零残留才算完成；
- 保持零依赖：只用 Node 内置模块，不引入 npm 包。
