# HUSKY-HOOKS —— 提交期闸门说明

本文档说明 `.husky/` 下的 git 钩子与 `scripts/husky/` 下校验脚本的分工。AI 钩子机制见 [AGENT-HOOKS.md](./AGENT-HOOKS.md)，脚本索引见 [README.md](./README.md)。

## 1. git 钩子总览（.husky/）

| 钩子 | 触发时机 | 执行的检查 |
|---|---|---|
| `pre-commit` | 每次 commit | `check:branch` → `check:design` → `check:structure` →（约束体系文件变更时）`test:hooks` + `check:confirm-set` → `lint-staged`（staged 文件排版修复） |
| `commit-msg` | commit 提交信息生成后 | 提交信息格式校验（Conventional Commits） |
| `pre-push` | 每次 push | `check:branch` → `check:design` → 全量 `lint` → 全量 `typecheck` → 全量 `build` |
| `post-checkout` | 切换分支后 | 分支命名**提醒**（不拦截；git 无"创建分支"钩子，硬拦放在 pre-commit / pre-push） |

## 2. 校验脚本（scripts/husky/）

| 脚本 | 校验内容 |
|---|---|
| `check-design.mjs` | tokens 产物与 design 源同步（重建 diff）+ SPEC↔tokens 一致性 + src 写死色值扫描（`design-allow` 豁免） |
| `check-branch-name.mjs` | 分支前缀（`feature/`、`bugfix/` 等）；detached HEAD 不在分支上，静默放行 |
| `check-commit-msg.mjs` | Conventional Commits 格式（冒号后恰好一个空格；Merge/Revert 等自动生成信息放行） |
| `check-confirm-set.mjs` | pre-tool-guard 确认集 ↔ settings.json ask 兜底 ↔ AGENTS.md 闸门本体表述的三处一致性 |
| `check-structure.mjs` | sites/ 登记、引用路径、集合一致性（排版类型三处同源）、文档↔现实一致性 |
| `design-consistency.mjs` | `check-design.mjs`（全量三项）与 `agent/claude/design-watch.mjs`（会话漂移检测取产物同步 + SPEC↔tokens 两项）共用的校验逻辑 |

## 3. 约定

- 校验脚本 clone 后 `pnpm install` 即可运行（钩子里的 `pnpm check:design`、`lint-staged` 等命令依赖安装；同名 `.test.mjs` 行为单测用 vitest，根 devDependency）；
- 闸门脚本以退出码表态：`exit 1` = 阻断提交/推送，stderr 写明原因与修复方式（通常是 `pnpm check:design` 或对应命令）;
- 分支命名是"提醒 + 硬拦"两段式：post-checkout 只提醒（`|| true` 不影响切换），硬拦在 pre-commit / pre-push;
- `lint-staged` 只修 staged 文件的排版（`--fix-type layout`），不改逻辑；
- 新增校验脚本放本目录并在 `scripts/README.md` 登记；修改本目录脚本须同步同名测试，由 test:hooks 与提交 / CI 闸门把关。
